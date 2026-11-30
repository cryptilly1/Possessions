import { describe, expect, it } from "vitest";
import { applyOp, type HouseOp, type OpContext } from "@/lib/domain/ops";
import type { HouseSnapshot } from "@/lib/domain/types";
import { claimable, claimPacket, claimTotals, latestClaimRite, openClaimRite } from "@/lib/engine";
import { buildSeed } from "@/lib/seed";

const NOW = new Date("2026-11-29T12:00:00.000Z");
let n = 0;
const ctx: OpContext = { now: NOW, newId: (p) => `${p}_${++n}` };

function run(s: HouseSnapshot, ...ops: HouseOp[]) {
  for (const op of ops) {
    const r = applyOp(s, op, ctx);
    if (!r.ok) throw new Error(r.error);
    s = r.snapshot;
  }
  return s;
}
const synced = () => run(buildSeed(NOW), { type: "intel.sync" });
const recallRite = (s: HouseSnapshot) => s.rites.find((r) => r.id === "rite:claim_prep:curse_24122_ward_toshiba")!;

describe("the claim packet", () => {
  it("puts the recall first for a cursed object, with the official notice and what is missing", () => {
    const p = claimPacket(buildSeed(NOW), "ward_toshiba", NOW)!;
    expect(p.kind).toBe("recall");
    expect(p.lines).toContainEqual({ label: "Recall", value: "CPSC #24122" });
    expect(p.lines).toContainEqual({ label: "Model", value: "PA1750-04" });
    expect(p.official?.url).toMatch(/^https:\/\/www\.cpsc\.gov\//);
    expect(p.steps[0]).toBe("Stop using it now.");
    // It has a model, but no receipt.
    expect(p.gaps.map((g) => g.key)).toEqual(["receipt"]);
    expect(p.text).toContain("RECALL REMEDY FOR TOSHIBA SATELLITE LAPTOP");
  });

  it("builds a warranty claim from a ward, using the serial and receipts already in the House", () => {
    const p = claimPacket(buildSeed(NOW), "ward_macbook", NOW)!;
    expect(p.kind).toBe("warranty");
    expect(p.lines).toContainEqual({ label: "Serial number", value: "C02ZX1ABCD12" });
    expect(p.lines).toContainEqual({ label: "Coverage", value: "AppleCare+" });
    expect(p.lines).toContainEqual({ label: "Price paid", value: "$1,999.00" });
    expect(p.evidence.map((e) => e.id).sort()).toEqual(["ev_mac_receipt", "ev_mac_warranty"]);
    expect(p.gaps).toEqual([]);
    expect(p.steps[0]).toMatch(/^Contact AppleCare\+ before /);
  });

  it("names every gap on a bare ward, and refuses things that cannot carry a claim", () => {
    const s = run(buildSeed(NOW), {
      type: "possession.create",
      input: { kind: "ward", subtype: "appliances", name: "Kettle", startsAt: NOW.toISOString(), expiresAt: "2027-11-29T12:00:00.000Z" },
    });
    const kettle = s.possessions.find((p) => p.name === "Kettle")!;
    expect(claimPacket(s, kettle.id, NOW)!.gaps.map((g) => g.key)).toEqual(["receipt", "serial", "model", "price"]);
    expect(claimPacket(s, "feeder_netflix", NOW)).toBeNull();
    expect(claimPacket(s, "license_passport", NOW)).toBeNull();
    expect(claimable(s, s.possessions.find((p) => p.id === "license_passport")!)).toBe(false);
  });
});

describe("a claim's life: filed, then paid or denied", () => {
  it("files with a case number, then pays out, logs it, emits the event and lifts the curse", () => {
    let s = synced();
    const id = recallRite(s).id;
    s = run(s, { type: "claim.update", riteId: id, status: "filed", reference: "DYN-55102" });
    expect(recallRite(s).claim).toMatchObject({ kind: "recall", status: "filed", reference: "DYN-55102", filedAt: NOW.toISOString() });

    const r = applyOp(s, { type: "claim.update", riteId: id, status: "paid", outcome: "replacement", amountMinor: 4999, liftCurse: true }, ctx);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.events).toContainEqual(expect.objectContaining({ type: "claim.paid", amountMinor: 4999, outcome: "replacement", currency: "USD" }));
    expect(recallRite(r.snapshot).claim).toMatchObject({ status: "paid", reference: "DYN-55102", paidAt: NOW.toISOString() });
    expect(r.snapshot.curses[0].status).toBe("resolved");
    expect(r.snapshot.activity[1].text).toBe("The claim on Toshiba Satellite laptop paid out: a replacement worth $49.99.");
    expect(r.snapshot.activity[0].text).toContain("The curse on Toshiba Satellite laptop was lifted");

    const t = claimTotals(r.snapshot);
    expect(t.paidMinor).toBe(4999);
    expect(t.paid).toHaveLength(1);
    expect(t.avoidedPerYearMinor).toBe(14388); // Dropbox's exorcism, counted separately
  });

  it("will not pay out without saying what came back and what it was worth", () => {
    const s = synced();
    const id = recallRite(s).id;
    expect(applyOp(s, { type: "claim.update", riteId: id, status: "paid", amountMinor: 100 }, ctx)).toMatchObject({ ok: false });
    expect(applyOp(s, { type: "claim.update", riteId: id, status: "paid", outcome: "refund" }, ctx)).toMatchObject({ ok: false });
    expect(applyOp(s, { type: "claim.update", riteId: id, status: "paid", outcome: "refund", amountMinor: -1 }, ctx)).toMatchObject({ ok: false });
  });

  it("keeps paid and denied final, and only lets claim rites carry a claim", () => {
    let s = synced();
    const id = recallRite(s).id;
    s = run(s, { type: "claim.update", riteId: id, status: "denied" });
    expect(applyOp(s, { type: "claim.update", riteId: id, status: "paid", outcome: "refund", amountMinor: 1 }, ctx)).toMatchObject({ ok: false });
    expect(claimTotals(s).paidMinor).toBe(0);
    expect(s.curses[0].status).toBe("active"); // a denial lifts nothing

    s = run(synced());
    const exorcise = s.rites.find((r) => r.type === "exorcise")!;
    expect(applyOp(s, { type: "claim.update", riteId: exorcise.id, status: "filed" }, ctx)).toMatchObject({ ok: false });
  });

  it("finds the open claim rite for a possession, and keeps a finished one findable", () => {
    let s = synced();
    expect(openClaimRite(s, "ward_toshiba")?.id).toBe("rite:claim_prep:curse_24122_ward_toshiba");
    const id = recallRite(s).id;
    s = run(
      s,
      { type: "claim.update", riteId: id, status: "paid", outcome: "replacement", amountMinor: 4999 },
      { type: "rite.transition", id, to: "doing", actor: "human" },
      { type: "rite.transition", id, to: "review", actor: "agent" },
      { type: "rite.transition", id, to: "done", actor: "human" },
    );
    expect(openClaimRite(s, "ward_toshiba")).toBeUndefined(); // nothing left to work on
    expect(latestClaimRite(s, "ward_toshiba")?.claim?.status).toBe("paid"); // but the outcome stays visible
  });
});
