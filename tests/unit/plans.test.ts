import { describe, expect, it } from "vitest";
import { applyOp, type HouseOp, type OpContext } from "@/lib/domain/ops";
import type { HouseSnapshot } from "@/lib/domain/types";
import { crossingComplete, crossingProgress, crossingSteps, entitlementsOf, importsThisMonth, PLANS, usage } from "@/lib/engine";
import { buildSeed, emptyHouse } from "@/lib/seed";

const NOW = new Date("2026-11-29T12:00:00.000Z");
let n = 0;
const ctx: OpContext = { now: NOW, newId: (p) => `${p}_p${++n}` };
const seed = (plan?: HouseSnapshot["house"]["plan"]) => {
  const s = buildSeed(NOW);
  if (plan) s.house.plan = plan;
  return s;
};
/** The demo seed already holds a mailbox find this month, which counts toward the quota. Quota tests start clean. */
const clean = (plan: HouseSnapshot["house"]["plan"]) => ({ ...seed(plan), haunts: [] });
const run = (s: HouseSnapshot, op: HouseOp) => applyOp(s, op, ctx);
const haunts = (count: number, source: "import" | "seance" | "extension" = "import") =>
  Array.from({ length: count }, (_, i) => ({ source, title: `H${i}`, suggestedKind: "feeder" as const }));

describe("plans", () => {
  it("Basic can fill forms by hand but not read documents; Pro can", () => {
    expect(PLANS.basic).toMatchObject({ ocr: false, autoSeance: false, manualSeance: true, importQuota: 10 });
    expect(PLANS.pro).toMatchObject({ ocr: true, autoSeance: true, intakeForward: true });
    expect(PLANS.family.arriving && PLANS.org.arriving).toBe(true);
    expect(entitlementsOf(seed("basic")).label).toBe("Basic");
  });

  it("the demo House is on Pro, so judges can see the cauldron read a receipt", () => {
    expect(entitlementsOf(seed()).ocr).toBe(true);
  });

  it("a new real House starts on Basic", () => {
    expect(emptyHouse("h", "My House", NOW).house.plan).toBe("basic");
  });
});

describe("import quota is enforced by the reducer", () => {
  it("allows imports up to the quota and refuses the rest with a plain explanation", () => {
    const s = clean("basic");
    const ok = run(s, { type: "haunt.add", haunts: haunts(10) });
    expect(ok.ok).toBe(true);
    if (!ok.ok) return;
    const over = run(ok.snapshot, { type: "haunt.add", haunts: haunts(1) });
    expect(over).toMatchObject({ ok: false });
    expect(!over.ok && over.error).toMatch(/10 imports a month and 0 are left\. Choose Pro/);
  });

  it("refuses a batch that would cross the line, and says how many are left", () => {
    const first = run(clean("basic"), { type: "haunt.add", haunts: haunts(8) });
    if (!first.ok) throw new Error("setup");
    const r = run(first.snapshot, { type: "haunt.add", haunts: haunts(3) });
    expect(!r.ok && r.error).toContain("2 are left");
  });

  it("counts only imports and séance finds, not browser haunts, and only this month", () => {
    const s = seed("basic");
    s.haunts = [];
    expect(run(s, { type: "haunt.add", haunts: haunts(50, "extension") }).ok).toBe(true);
    const last = new Date("2026-10-15T00:00:00Z").toISOString();
    s.haunts = Array.from({ length: 10 }, (_, i) => ({ id: `old${i}`, houseId: s.house.id, source: "import" as const, title: "old", suggestedKind: "feeder" as const, detectedAt: last, status: "pending" as const }));
    expect(importsThisMonth(s, NOW)).toBe(0);
    expect(run(s, { type: "haunt.add", haunts: haunts(10) }).ok).toBe(true);
  });

  it("counts the seeded mailbox find, so the demo shows real usage", () => {
    expect(importsThisMonth(seed("basic"), NOW)).toBe(1);
  });

  it("Pro has room, and usage reports it", () => {
    const s = seed("pro");
    expect(run(s, { type: "haunt.add", haunts: haunts(100) }).ok).toBe(true);
    expect(usage(s, NOW)).toMatchObject({ imports: { used: 1, limit: 200 }, documents: { used: 3, limit: 1000 } });
  });
});

describe("document limit", () => {
  it("stops at the plan's limit", () => {
    const s = seed("basic");
    s.evidence = Array.from({ length: 15 }, (_, i) => ({ id: `e${i}`, houseId: s.house.id, title: "t", fileName: "f", mime: "x", uploadedAt: NOW.toISOString() }));
    const r = run(s, { type: "evidence.add", evidence: { title: "one more", fileName: "f", mime: "x" } });
    expect(!r.ok && r.error).toMatch(/up to 15 documents/);
  });
});

describe("house.clear and house.cleanup", () => {
  it("clear empties the House but keeps its identity, plan and settings", () => {
    const s = seed();
    const r = run(s, { type: "house.clear" });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.snapshot).toMatchObject({ possessions: [], evidence: [], rites: [], haunts: [], curses: [], activity: [] });
    expect(r.snapshot.house).toMatchObject({ name: "The Hollow House", plan: "pro", id: s.house.id });
    expect(r.snapshot.house.crossing.firstSummon).toBe(false);
  });

  it("cleanup drops old finished records but never pending ones or active curses", () => {
    const s = seed();
    const old = new Date("2026-01-01T00:00:00Z").toISOString();
    s.haunts = [
      { id: "a", houseId: s.house.id, source: "import", title: "a", suggestedKind: "feeder", detectedAt: old, status: "dismissed" },
      { id: "b", houseId: s.house.id, source: "import", title: "b", suggestedKind: "feeder", detectedAt: old, status: "pending" },
    ];
    s.curses = [{ ...s.curses[0], id: "old-active", matchedAt: old }, { ...s.curses[0], id: "old-resolved", matchedAt: old, status: "resolved" }];
    s.activity = [{ id: "x", houseId: s.house.id, at: old, kind: "k", text: "ancient" }, ...s.activity];
    const r = run(s, { type: "house.cleanup", olderThanDays: 90 });
    if (!r.ok) throw new Error("cleanup");
    expect(r.snapshot.haunts.map((h) => h.id)).toEqual(["b"]);
    expect(r.snapshot.curses.map((c) => c.id)).toEqual(["old-active"]);
    expect(r.snapshot.activity.some((a) => a.id === "x")).toBe(false);
    expect(r.snapshot.possessions).toHaveLength(s.possessions.length);
  });
});

describe("Crossing checklist", () => {
  it("never claims a connection that does not exist", () => {
    const s = seed();
    const steps = crossingSteps(s);
    expect(steps.find((x) => x.id === "seance")).toMatchObject({ done: false, needsConnection: true });
    expect(steps.find((x) => x.id === "extension")).toMatchObject({ done: false, needsConnection: true });
    expect(crossingComplete(s)).toBe(false);
  });

  it("derives summon and evidence from real data", () => {
    const e = emptyHouse("h", "My House", NOW);
    expect(crossingSteps(e).filter((x) => x.done)).toHaveLength(0);
    expect(crossingProgress(e)).toEqual({ done: 0, total: 6 });
    const withData = seed();
    expect(crossingSteps(withData).find((x) => x.id === "summon")?.done).toBe(true);
    expect(crossingSteps(withData).find((x) => x.id === "evidence")?.done).toBe(true);
  });

  it("completes only when every step, including real connections, is done", () => {
    const s = seed();
    s.house.crossing = { ...s.house.crossing, seanceConnected: true, extensionConnected: true, ghostTourSeen: true, houseNamed: true };
    expect(crossingComplete(s)).toBe(true);
  });
});
