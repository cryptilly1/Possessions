import { describe, expect, it } from "vitest";
import type { Feeder, HouseSnapshot } from "@/lib/domain/types";
import { houseSnapshotSchema } from "@/lib/domain/types";
import { buildSeed } from "@/lib/seed";
import {
  addMonths,
  canTransition,
  computeRituals,
  deriveAlerts,
  drainSeries,
  feederBadges,
  feederVerdict,
  filterRituals,
  formatMoney,
  isDormant,
  lifetimeSpend,
  monthlyDrain,
  monthlyMinor,
  monthsBetween,
  monthsWithoutUse,
  mutation,
  newProposals,
  parseMoney,
  usageContext,
  vitality,
  wardStatus,
  estimatedValueMinor,
} from "@/lib/engine";

const NOW = new Date("2026-11-29T12:00:00.000Z");
const seed = (): HouseSnapshot => buildSeed(NOW);
const feeder = (s: HouseSnapshot, id: string) => s.possessions.find((p) => p.id === id) as Feeder;

describe("time helpers", () => {
  it("clamps month overflow", () => {
    expect(addMonths(new Date("2026-01-31T00:00:00Z"), 1).toISOString()).toBe("2026-02-28T00:00:00.000Z");
    expect(addMonths(NOW, -9).toISOString().slice(0, 10)).toBe("2026-02-28");
  });
  it("counts whole months", () => {
    expect(monthsBetween("2026-01-15T00:00:00Z", new Date("2026-03-14T00:00:00Z"))).toBe(1);
    expect(monthsBetween("2026-01-15T00:00:00Z", new Date("2026-03-15T00:00:00Z"))).toBe(2);
  });
});

describe("money", () => {
  it("formats and parses", () => {
    expect(formatMoney(5096, "USD")).toBe("$50.96");
    expect(parseMoney("1,299.50")).toBe(129950);
    expect(parseMoney("abc")).toBeNull();
    expect(parseMoney("1.2.3")).toBeNull();
  });
  it("normalises cycles to monthly", () => {
    expect(monthlyMinor(14400, "yearly")).toBe(1200);
    expect(monthlyMinor(3000, "quarterly")).toBe(1000);
    expect(monthlyMinor(1000, "weekly")).toBe(4333);
  });
});

describe("seed", () => {
  it("is a valid snapshot", () => {
    expect(() => houseSnapshotSchema.parse(seed())).not.toThrow();
  });
});

describe("feeding room", () => {
  it("totals the monthly drain to $90.96", () => {
    const d = monthlyDrain(seed());
    expect(d.totalMinor).toBe(9096);
    expect(formatMoney(d.totalMinor, d.currency)).toBe("$90.96");
    expect(d.lines.map((l) => l.feeder.name)).toEqual(["Kiro Pro+", "Adobe Creative Cloud", "Netflix", "Spotify Premium", "Calm"]);
  });

  it("flags Adobe as dormant, paid for 9 months without use", () => {
    const adobe = feeder(seed(), "feeder_adobe");
    expect(monthsWithoutUse(adobe, NOW)).toBe(9);
    expect(isDormant(adobe, NOW, usageContext(seed()))).toBe(true);
    expect(feederBadges(adobe, NOW, usageContext(seed()))).toContain("DORMANT_BUT_ALIVE");
  });

  it("does not flag feeders in use", () => {
    expect(isDormant(feeder(seed(), "feeder_spotify"), NOW, usageContext(seed()))).toBe(false);
    expect(isDormant(feeder(seed(), "feeder_calm"), NOW, usageContext(seed()))).toBe(false);
  });

  it("detects the Netflix mutation", () => {
    const m = mutation(feeder(seed(), "feeder_netflix"), NOW);
    expect(m).toMatchObject({ fromMinor: 1099, toMinor: 1299, pctIncrease: 18 });
    expect(feederBadges(feeder(seed(), "feeder_netflix"), NOW, usageContext(seed()))[0]).toBe("MUTATION");
  });

  it("ignores old or non-increasing price changes", () => {
    const n = feeder(seed(), "feeder_netflix");
    const old = { ...n, priceHistory: [{ at: "2026-01-01T00:00:00Z", amountMinor: 900 }, { at: "2026-02-01T00:00:00Z", amountMinor: 1000 }] };
    expect(mutation(old, NOW)).toBeNull();
    const drop = { ...n, priceHistory: [{ at: "2026-11-01T00:00:00Z", amountMinor: 1500 }, { at: "2026-11-10T00:00:00Z", amountMinor: 1000 }] };
    expect(mutation(drop, NOW)).toBeNull();
  });

  it("flags a ritual soon within 14 days", () => {
    expect(feederBadges(feeder(seed(), "feeder_spotify"), NOW, usageContext(seed()))).toContain("RITUAL_SOON");
  });

  it("computes lifetime spend across a price change", () => {
    // 30 months at 10.99 up to the change 20 days ago (29 whole months), then 0 whole months at 12.99
    const n = feeder(seed(), "feeder_netflix");
    expect(lifetimeSpend(n, NOW)).toBe(29 * 1099);
    expect(lifetimeSpend(feeder(seed(), "feeder_adobe"), NOW)).toBe(11 * 1999);
  });

  it("measures the defeated feeder over its life, not to today", () => {
    const d = feeder(seed(), "feeder_dropbox");
    expect(lifetimeSpend(d, NOW)).toBe(25 * 1199);
    expect(d.recoveredMinor).toBe(14388);
  });
});

describe("drain trajectory", () => {
  it("ends at today's drain and remembers past prices and the exorcised feeder", () => {
    const series = drainSeries(seed(), NOW, 12);
    expect(series).toHaveLength(12);
    expect(series.at(-1)!.totalMinor).toBe(9096);
    // A month ago: Netflix cost 10.99, Dropbox (exorcised 21 days ago) still fed, and Kiro (started 2 months ago) too.
    expect(series.at(-2)!.totalMinor).toBe(1999 + 1099 + 999 + 799 + 1199 + 4000);
    // Before Calm (6 months) and Adobe (11 months) began, the drain was smaller.
    expect(series[0].totalMinor).toBeLessThan(series.at(-2)!.totalMinor);
  });
});

describe("verdicts", () => {
  it("rules Adobe SAFE TO EXORCISE with a cancel-before date", () => {
    const s = seed();
    const v = feederVerdict(feeder(s, "feeder_adobe"), s, NOW);
    expect(v.kind).toBe("safe_to_exorcise");
    expect(v.headline).toBe("SAFE TO EXORCISE");
    expect(v.action).toMatch(/^Cancel before .* to avoid the next charge\.$/);
    expect(v.reason).toContain("9 months without opening the service");
    expect(v.evidenceFound).toEqual(["Adobe Creative Cloud receipt"]);
    expect(v.savesPerYearMinor).toBe(1999 * 12);
  });

  it("asks for evidence when a dormant feeder has none", () => {
    const s = seed();
    s.evidence = [];
    s.possessions = s.possessions.map((p) => (p.id === "feeder_adobe" ? { ...p, evidenceIds: [] } : p));
    const v = feederVerdict(feeder(s, "feeder_adobe"), s, NOW);
    expect(v.kind).toBe("investigate");
    expect(v.reason).toContain("proof of purchase");
  });

  it("advises caution while a commitment is running", () => {
    const s = seed();
    const adobe = { ...feeder(s, "feeder_adobe"), commitmentEndsAt: "2027-03-01T00:00:00Z" };
    expect(feederVerdict(adobe, s, NOW).kind).toBe("caution");
  });

  it("lets used feeders live", () => {
    const s = seed();
    const v = feederVerdict(feeder(s, "feeder_spotify"), s, NOW);
    expect(v.kind).toBe("keep");
    expect(v.savesPerMonthMinor).toBe(0);
  });
});

describe("wards", () => {
  it("weakens at 18 days", () => {
    const s = seed();
    const mac = s.possessions.find((p) => p.id === "ward_macbook");
    if (mac?.kind !== "ward") throw new Error("seed");
    const st = wardStatus(mac, NOW);
    expect(st.state).toBe("weakening");
    expect(st.daysLeft).toBe(18);
    expect(st.message).toBe("Warranty expires in 18 days.");
    expect(st.label).toBe("WARD WEAKENING");
  });

  it("reports active and expired", () => {
    const s = seed();
    const mac = s.possessions.find((p) => p.id === "ward_macbook");
    if (mac?.kind !== "ward") throw new Error("seed");
    expect(wardStatus({ ...mac, expiresAt: "2027-06-01T00:00:00Z" }, NOW).state).toBe("active");
    expect(wardStatus({ ...mac, expiresAt: "2026-06-01T00:00:00Z" }, NOW).state).toBe("expired");
  });
});

describe("value estimate", () => {
  it("depreciates 20% a year with a 20% floor, and is null without a price", () => {
    const mac = seed().possessions.find((p) => p.id === "ward_macbook");
    if (mac?.kind !== "ward") throw new Error("seed");
    // About 2 years old: roughly 60% of 1999.00
    const v = estimatedValueMinor(mac, NOW)!;
    expect(v).toBeGreaterThan(199900 * 0.55);
    expect(v).toBeLessThan(199900 * 0.65);
    expect(estimatedValueMinor({ ...mac, startsAt: "2000-01-01T00:00:00Z" }, NOW)).toBe(Math.round(199900 * 0.2));
    expect(estimatedValueMinor({ ...mac, purchasePriceMinor: undefined }, NOW)).toBeNull();
  });
});

describe("vitality", () => {
  it("is strained for the demo House and explains why", () => {
    const v = vitality(seed(), NOW);
    expect(v.score).toBeGreaterThanOrEqual(0);
    expect(v.score).toBeLessThan(75);
    expect(v.penalties.map((p) => p.reason)).toEqual(
      expect.arrayContaining(["Active hexes", "Wards weakening or broken", "Price mutations"]),
    );
    expect(v.vitals.recoveredMinor).toBe(14388);
  });

  it("is thriving for an empty House", () => {
    const s = seed();
    s.possessions = [];
    s.curses = [];
    expect(vitality(s, NOW)).toMatchObject({ score: 100, level: "thriving" });
  });

  it("never leaves 0..100", () => {
    const s = seed();
    s.curses = Array.from({ length: 10 }, (_, i) => ({ ...s.curses[0], id: `c${i}` }));
    const v = vitality(s, NOW);
    expect(v.score).toBeGreaterThanOrEqual(0);
    expect(v.score).toBeLessThanOrEqual(100);
  });
});

describe("alerts", () => {
  it("raises the demo spine, severe first", () => {
    const alerts = deriveAlerts(seed(), NOW);
    const ids = alerts.map((a) => a.id);
    expect(ids).toEqual(
      expect.arrayContaining([
        "exorcise:feeder_adobe",
        "mutation:feeder_netflix",
        "ward:ward_macbook",
        "curse:curse_24122_ward_toshiba",
        "expiry:license_passport",
        "haunts:pending",
      ]),
    );
    expect(alerts[0].severity).toBe("severe");
    const order = alerts.map((a) => a.severity);
    expect(order).toEqual([...order].sort((a, b) => ({ severe: 3, warn: 2, info: 1 })[b] - { severe: 3, warn: 2, info: 1 }[a]));
  });

  it("hides dismissed and snoozed alerts until the snooze ends", () => {
    const s = seed();
    s.house.alertStates = {
      "ward:ward_macbook": { state: "dismissed" },
      "mutation:feeder_netflix": { state: "snoozed", until: "2026-12-05T00:00:00Z" },
      "haunts:pending": { state: "snoozed", until: "2026-11-01T00:00:00Z" },
    };
    const ids = deriveAlerts(s, NOW).map((a) => a.id);
    expect(ids).not.toContain("ward:ward_macbook");
    expect(ids).not.toContain("mutation:feeder_netflix");
    expect(ids).toContain("haunts:pending");
  });

  it("names the curse owner", () => {
    const a = deriveAlerts(seed(), NOW).find((x) => x.id.startsWith("curse:"))!;
    expect(a.title).toBe("HEXED OBJECT DETECTED: Toshiba Satellite laptop");
  });
});

describe("rites", () => {
  it("proposes exorcism of Adobe, ward prep, and curse remedy, once", () => {
    const s = seed();
    const ids = newProposals(s, NOW).map((p) => p.id);
    expect(ids).toEqual(
      expect.arrayContaining(["rite:exorcise:feeder_adobe", "rite:renew_prep:ward_macbook", "rite:claim_prep:curse_24122_ward_toshiba"]),
    );
    s.rites = newProposals(s, NOW).map((p) => ({ ...p, status: "todo", createdAt: NOW.toISOString() }));
    expect(newProposals(s, NOW)).toHaveLength(0);
  });

  const rite = (over: Partial<import("@/lib/domain/types").Rite> = {}) => ({
    id: "r",
    houseId: "h",
    type: "exorcise" as const,
    title: "t",
    verdict: "v",
    risk: "high" as const,
    status: "todo" as const,
    createdAt: NOW.toISOString(),
    ...over,
  });

  it("makes execution impossible without approval", () => {
    expect(canTransition(rite({ status: "review" }), "done", "human")).toMatchObject({ ok: false });
    expect(canTransition(rite({ status: "review", approvedAt: "x" }), "done", "human")).toEqual({ ok: true });
  });

  it("blocks agents from approving or executing high-risk rites", () => {
    expect(canTransition(rite(), "doing", "agent")).toMatchObject({ ok: false });
    expect(canTransition(rite({ status: "review", approvedAt: "x" }), "done", "agent")).toMatchObject({ ok: false });
    expect(canTransition(rite({ risk: "low" }), "doing", "agent")).toEqual({ ok: true });
  });

  it("rejects illegal jumps and pending agent questions", () => {
    expect(canTransition(rite(), "done", "human")).toMatchObject({ ok: false });
    const waiting = rite({ status: "review", approvedAt: "x", inbox: { question: "Which card?" } });
    expect(canTransition(waiting, "done", "human")).toMatchObject({ ok: false });
    expect(canTransition({ ...waiting, inbox: { question: "Which card?", answer: "Visa" } }, "done", "human")).toEqual({ ok: true });
  });
});

describe("rituals", () => {
  it("derives one omen per target at the earliest default still ahead", () => {
    const list = computeRituals(seed(), NOW);
    const mac = list.find((r) => r.id === "derived:ward_macbook")!;
    // 18 days left, largest offset that fits is 14 days before, so due in 4 days.
    expect(Math.round((new Date(mac.dueAt).getTime() - NOW.getTime()) / 86_400_000)).toBe(4);
    expect(list.find((r) => r.id === "derived:feeder_dropbox")).toBeUndefined();
    expect(list.map((r) => r.dueAt)).toEqual([...list.map((r) => r.dueAt)].sort());
  });

  it("fires immediately when inside the smallest offset", () => {
    const s = seed();
    s.possessions = s.possessions.map((p) => (p.id === "feeder_spotify" ? { ...p, nextRenewalAt: "2026-11-29T20:00:00Z" } : p));
    const r = computeRituals(s, NOW).find((x) => x.id === "derived:feeder_spotify")!;
    expect(new Date(r.dueAt).getTime()).toBeLessThanOrEqual(NOW.getTime() + 86_400_000);
  });

  it("respects stored done and snoozed state and filters", () => {
    const s = seed();
    s.rituals = [
      { id: "derived:ward_macbook", houseId: s.house.id, label: "", dueAt: NOW.toISOString(), category: "safety", status: "done", origin: "derived" },
      { id: "derived:feeder_spotify", houseId: s.house.id, label: "", dueAt: NOW.toISOString(), category: "money", status: "snoozed", snoozedUntil: "2026-12-10T00:00:00Z", origin: "derived" },
    ];
    const all = filterRituals(computeRituals(s, NOW), "all", NOW);
    expect(all.find((r) => r.id === "derived:ward_macbook")).toBeUndefined();
    expect(all.find((r) => r.id === "derived:feeder_spotify")).toBeUndefined();
    expect(filterRituals(computeRituals(s, NOW), "money", NOW).every((r) => r.category === "money")).toBe(true);
  });
});
