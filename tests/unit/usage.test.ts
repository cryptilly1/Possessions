import { describe, expect, it } from "vitest";
import { applyOp, type OpContext } from "@/lib/domain/ops";
import type { Feeder, HouseSnapshot } from "@/lib/domain/types";
import { runTool } from "@/lib/confessor/toolkit";
import {
  ATTESTATION_DAYS,
  deriveAlerts,
  feederBadges,
  feederVerdict,
  newProposals,
  NO_OBSERVATION,
  usageContext,
  usageState,
  validAttestation,
  vitality,
} from "@/lib/engine";
import { buildSeed } from "@/lib/seed";

const NOW = new Date("2026-11-29T12:00:00.000Z");
const day = (n: number) => new Date(NOW.getTime() + n * 86_400_000).toISOString();
const months = (n: number) => {
  const d = new Date(NOW);
  d.setUTCMonth(d.getUTCMonth() - n);
  return d.toISOString();
};
let ids = 0;
const ctx: OpContext = { now: NOW, newId: (p) => `${p}_u${++ids}` };

/** Adobe, but with the usage facts we choose. The seed's Adobe has been confirmed unused. */
function world(patch: Partial<Feeder>, extensionConnected = false): { s: HouseSnapshot; f: Feeder } {
  const s = buildSeed(NOW);
  s.house.crossing.webVisitsObserved = extensionConnected;
  s.possessions = s.possessions.map((p) => (p.id === "feeder_adobe" ? ({ ...p, ...patch } as Feeder) : p));
  return { s, f: s.possessions.find((p) => p.id === "feeder_adobe") as Feeder };
}
const state = (patch: Partial<Feeder>, ext = false) => {
  const { s, f } = world(patch, ext);
  return usageState(f, NOW, usageContext(s));
};

describe("usageState: three honest answers", () => {
  it("is in use when it was used within two months, whatever else is true", () => {
    expect(state({ lastUsedAt: day(-20), usageAttestedAt: undefined, usageChannels: [] })).toBe("in_use");
  });

  it("CAN'T TELL for a Mac app: unused on record, but the House cannot see a desktop app", () => {
    // The Kiro-on-a-Mac case. It is paid for on the web, used as an app, and the browser extension is installed.
    expect(state({ usageChannels: ["desktop"], usageAttestedAt: undefined }, true)).toBe("unknown");
  });

  it("CAN'T TELL when nothing was ever recorded, instead of assuming never used", () => {
    expect(state({ lastUsedAt: null, usageChannels: [], usageAttestedAt: undefined })).toBe("unknown");
  });

  it("is dormant once the user confirms they have not used it", () => {
    expect(state({ usageChannels: ["desktop"], usageAttestedAt: day(-5) })).toBe("dormant");
  });

  it("stops trusting a confirmation after 60 days", () => {
    expect(state({ usageAttestedAt: day(-(ATTESTATION_DAYS - 1)) })).toBe("dormant");
    expect(state({ usageAttestedAt: day(-(ATTESTATION_DAYS + 1)) })).toBe("unknown");
  });

  it("voids a confirmation if any use was recorded after it", () => {
    expect(state({ lastUsedAt: day(-40), usageAttestedAt: day(-50) })).toBe("in_use"); // used 40 days ago: in use anyway
    // Used 3 months ago, confirmed unused 10 days ago: confirmation is later than the use, so it counts.
    expect(state({ lastUsedAt: months(3), usageAttestedAt: day(-10) })).toBe("dormant");
    // Confirmation older than the last use cannot vouch for the time since.
    expect(state({ lastUsedAt: months(3), usageAttestedAt: months(4) })).toBe("unknown");
  });

  it("ignores a confirmation dated in the future", () => {
    expect(state({ usageAttestedAt: day(+3) })).toBe("unknown");
  });

  it("is dormant without asking only when EVERY place the user uses it is watched", () => {
    expect(state({ usageChannels: ["web"], usageAttestedAt: undefined }, true)).toBe("dormant");
    expect(state({ usageChannels: ["web", "desktop"], usageAttestedAt: undefined }, true)).toBe("unknown");
    expect(state({ usageChannels: ["web", "mobile"], usageAttestedAt: undefined }, true)).toBe("unknown");
    expect(state({ usageChannels: [], usageAttestedAt: undefined }, true)).toBe("unknown"); // told nothing: not "web only"
    expect(state({ usageChannels: ["web"], usageAttestedAt: undefined }, false)).toBe("unknown"); // no extension: nothing is watched
  });

  it("only watches what a real connection provides", () => {
    expect(usageContext(buildSeed(NOW)).observed).toEqual([]);
    const s = buildSeed(NOW);
    s.house.crossing.webVisitsObserved = true;
    expect(usageContext(s).observed).toEqual(["web"]);
  });

  it("does NOT treat an installed extension as watching your browser use", () => {
    // The extension reports checkouts, not visits. Connected is not the same as observing.
    const s = buildSeed(NOW);
    s.house.crossing.extensionConnected = true;
    expect(usageContext(s).observed).toEqual([]);
  });

  it("does not apply to defeated feeders", () => {
    expect(state({ status: "defeated" })).toBe("in_use");
  });

  it("reports which confirmation counts", () => {
    const { f } = world({ usageAttestedAt: day(-3) });
    expect(validAttestation(f, NOW)?.toISOString()).toBe(day(-3));
    expect(validAttestation({ ...f, usageAttestedAt: day(-90) }, NOW)).toBeNull();
    expect(validAttestation({ ...f, usageAttestedAt: undefined }, NOW)).toBeNull();
  });
});

describe("verdicts never call unseen use wasteful", () => {
  const unknownWorld = () => world({ usageChannels: ["desktop"], usageAttestedAt: undefined }, true);

  it("asks the question and saves nothing when it cannot tell", () => {
    const { s, f } = unknownWorld();
    const v = feederVerdict(f, s, NOW);
    expect(v).toMatchObject({ kind: "investigate", headline: "CAN'T TELL IF YOU USE IT", needsUsageAnswer: true, savesPerYearMinor: 0, savesPerMonthMinor: 0 });
    expect(v.action).toBe("Tell the House: do you still use Adobe Creative Cloud?");
    expect(v.reason).toContain("cannot see your desktop app");
    expect(v.reason).toContain("will not call this wasteful until you say so");
    expect(v.headline).not.toMatch(/SAFE/);
  });

  it("explains when it was never told how the service is used", () => {
    const { s, f } = world({ usageChannels: undefined, usageAttestedAt: undefined });
    expect(feederVerdict(f, s, NOW).reason).toContain("an app or a phone leaves no trace in a browser");
  });

  it("says SAFE TO EXORCISE, and who confirmed it, once the user says so", () => {
    const { s, f } = world({ usageAttestedAt: day(-5) });
    const v = feederVerdict(f, s, NOW);
    expect(v).toMatchObject({ kind: "safe_to_exorcise", needsUsageAnswer: false });
    expect(v.reason).toMatch(/You confirmed on .* that you have not used it/);
  });

  it("does not ask about feeders that are plainly in use", () => {
    const s = buildSeed(NOW);
    expect(feederVerdict(s.possessions.find((p) => p.id === "feeder_spotify") as Feeder, s, NOW).needsUsageAnswer).toBe(false);
  });
});

describe("everything downstream respects the question", () => {
  it("raises a gentle usage alert, not a savings alert", () => {
    const { s } = world({ usageAttestedAt: undefined });
    const ids = deriveAlerts(s, NOW).map((a) => a.id);
    expect(ids).toContain("usage:feeder_adobe");
    expect(ids).not.toContain("exorcise:feeder_adobe");
    const alert = deriveAlerts(s, NOW).find((a) => a.id === "usage:feeder_adobe")!;
    expect(alert).toMatchObject({ category: "usage", severity: "info" });
    expect(alert.savingsMinor).toBeUndefined();
  });

  it("raises the savings alert once confirmed", () => {
    const { s } = world({ usageAttestedAt: day(-2) });
    const ids = deriveAlerts(s, NOW).map((a) => a.id);
    expect(ids).toContain("exorcise:feeder_adobe");
    expect(ids).not.toContain("usage:feeder_adobe");
  });

  it("proposes no exorcism for a feeder it cannot judge", () => {
    expect(newProposals(world({ usageAttestedAt: undefined }).s, NOW).map((p) => p.id)).not.toContain("rite:exorcise:feeder_adobe");
    expect(newProposals(world({ usageAttestedAt: day(-2) }).s, NOW).map((p) => p.id)).toContain("rite:exorcise:feeder_adobe");
  });

  it("does not dock vitality for spend it cannot call wasted", () => {
    const unknown = vitality(world({ usageAttestedAt: undefined }).s, NOW);
    const confirmed = vitality(world({ usageAttestedAt: day(-2) }).s, NOW);
    expect(unknown.penalties.map((p) => p.reason)).not.toContain("Dormant feeders drink your money");
    expect(confirmed.penalties.map((p) => p.reason)).toContain("Dormant feeders drink your money");
    expect(unknown.score).toBeGreaterThan(confirmed.score);
  });

  it("badges the feeder honestly", () => {
    const { s, f } = world({ usageAttestedAt: undefined });
    const b = feederBadges(f, NOW, usageContext(s));
    expect(b).toContain("USAGE_UNKNOWN");
    expect(b).not.toContain("DORMANT_BUT_ALIVE");
    expect(feederBadges(f, NOW, NO_OBSERVATION)).toContain("USAGE_UNKNOWN");
  });

  it("the Confessor and MCP tools say 'can't tell' too", () => {
    const { s } = world({ usageAttestedAt: undefined });
    const r = runTool("exorcise_candidates", {}, { snapshot: s, now: NOW }) as { items: { name: string; verdict: string; savesPerYear: string }[] };
    expect(r.items[0]).toMatchObject({ name: "Adobe Creative Cloud", verdict: "CAN'T TELL IF YOU USE IT", savesPerYear: "$0.00" });
    const found = runTool("find_possession", { query: "adobe" }, { snapshot: s, now: NOW }) as { matches: { usage: string }[] };
    expect(found.matches[0].usage).toBe("unknown");
  });
});

describe("usage.report", () => {
  const unknown = () => world({ usageAttestedAt: undefined }).s;

  it("'unused' confirms dormancy and unlocks the verdict", () => {
    const r = applyOp(unknown(), { type: "usage.report", id: "feeder_adobe", answer: "unused" }, ctx);
    if (!r.ok) throw new Error(r.error);
    const f = r.snapshot.possessions.find((p) => p.id === "feeder_adobe") as Feeder;
    expect(f.usageAttestedAt).toBe(NOW.toISOString());
    expect(feederVerdict(f, r.snapshot, NOW).kind).toBe("safe_to_exorcise");
    expect(r.snapshot.activity[0]).toMatchObject({ kind: "usage", text: "You confirmed you have not used Adobe Creative Cloud lately." });
  });

  it("'used' resets the clock, records who said so, and voids any confirmation", () => {
    const withAttest = world({ usageAttestedAt: day(-5) }).s;
    const r = applyOp(withAttest, { type: "usage.report", id: "feeder_adobe", answer: "used" }, ctx);
    if (!r.ok) throw new Error(r.error);
    const f = r.snapshot.possessions.find((p) => p.id === "feeder_adobe") as Feeder;
    expect(f).toMatchObject({ lastUsedAt: NOW.toISOString(), lastUsedSource: "manual" });
    expect(f.usageAttestedAt).toBeUndefined();
    expect(feederVerdict(f, r.snapshot, NOW)).toMatchObject({ kind: "keep", savesPerYearMinor: 0 });
    expect(deriveAlerts(r.snapshot, NOW).map((a) => a.id)).not.toContain("exorcise:feeder_adobe");
  });

  it("refuses non-feeders and unknown ids", () => {
    expect(applyOp(buildSeed(NOW), { type: "usage.report", id: "ward_macbook", answer: "used" }, ctx).ok).toBe(false);
    expect(applyOp(buildSeed(NOW), { type: "usage.report", id: "nope", answer: "used" }, ctx).ok).toBe(false);
  });

  it("a later 'used' beats an earlier 'unused', and the order matters", () => {
    let s = unknown();
    for (const answer of ["unused", "used"] as const) {
      const r = applyOp(s, { type: "usage.report", id: "feeder_adobe", answer }, ctx);
      if (!r.ok) throw new Error(r.error);
      s = r.snapshot;
    }
    expect(usageState(s.possessions.find((p) => p.id === "feeder_adobe") as Feeder, NOW, usageContext(s))).toBe("in_use");
  });
});
