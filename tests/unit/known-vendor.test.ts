import { describe, expect, it } from "vitest";
import { ownedPlan, ownedVendor, queuedPlan, queuedVendor } from "@/lib/domain/known-vendor";
import type { Evidence } from "@/lib/domain/types";
import { buildSeed } from "@/lib/seed";

const s = buildSeed(new Date("2026-11-29T12:00:00Z"));

describe("ownedVendor", () => {
  it("recognises a vendor by name or brand, ignoring case and punctuation", () => {
    expect(ownedVendor(s, "Netflix")).toBe(true);
    expect(ownedVendor(s, "NETFLIX.COM")).toBe(true);
    expect(ownedVendor(s, "Adobe")).toBe(true);
    expect(ownedVendor(s, "spotify")).toBe(true);
  });
  it("does not match strangers, blanks, or things already exorcised", () => {
    expect(ownedVendor(s, "Hulu")).toBe(false);
    expect(ownedVendor(s, "")).toBe(false);
    expect(ownedVendor(s, "Dropbox")).toBe(false); // defeated: it may come back as a new haunt
  });
});

describe("queuedVendor", () => {
  it("sees pending haunts only", () => {
    expect(queuedVendor(s, "Canva")).toBe(true);
    expect(queuedVendor(s, "canva")).toBe(true);
    expect(queuedVendor(s, "Hulu")).toBe(false);
    const dismissed = { ...s, haunts: s.haunts.map((h) => ({ ...h, status: "dismissed" as const })) };
    expect(queuedVendor(dismissed, "Canva")).toBe(false);
  });
});

describe("ownedPlan: one company can hold several plans", () => {
  // The demo House holds Netflix at $12.99 a month.
  const netflix = { vendor: "Netflix", currency: "USD", cycle: "monthly" as const };
  const withEvidence = (e: Partial<Evidence>) => ({
    ...s,
    evidence: [...s.evidence, { id: "ev_test", houseId: s.house.id, title: "A file", fileName: "file.pdf", mime: "application/pdf", uploadedAt: "2026-11-01T00:00:00.000Z", possessionId: "feeder_netflix", ...e }],
  });

  it("is none for a company the House does not hold", () => {
    expect(ownedPlan(s, { vendor: "Hulu", amountMinor: 1799 }).state).toBe("none");
  });

  it("the same price and cycle is the plan already held, within 5%", () => {
    expect(ownedPlan(s, { ...netflix, amountMinor: 1299 }).state).toBe("same");
    expect(ownedPlan(s, { ...netflix, amountMinor: 1340 }).state).toBe("same");
  });

  it("a clearly different price, or a different cycle, is another plan, and says what is held", () => {
    const other = ownedPlan(s, { ...netflix, amountMinor: 2599 });
    expect(other).toEqual({ state: "other_plan", held: [{ name: "Netflix", amountMinor: 1299, currency: "USD", cycle: "monthly" }] });
    expect(ownedPlan(s, { ...netflix, amountMinor: 1299, cycle: "yearly" }).state).toBe("other_plan");
  });

  it("with no price in the mail, plans cannot be told apart: it is possible, not held", () => {
    const r = ownedPlan(s, { vendor: "Netflix" });
    expect(r.state).toBe("possible");
    expect(r).toMatchObject({ held: [{ name: "Netflix", amountMinor: 1299, cycle: "monthly" }] });
  });

  it("says which record made it the same plan", () => {
    expect(ownedPlan(s, { ...netflix, amountMinor: 1299 })).toEqual({ state: "same", by: "the same price and cycle" });
    const h = withEvidence({ title: "Netflix receipt #INV-77 2026" });
    expect(ownedPlan(h, { ...netflix, amountMinor: 2599, orderRefs: ["INV-77"] })).toEqual({ state: "same", by: "a receipt number on file" });
    expect(ownedPlan(s, { ...netflix, amountMinor: 1299, signals: ["price_change"] })).toEqual({ state: "same", by: "a price-change notice" });
  });

  it("a receipt number or date that matches makes a priceless find the same plan", () => {
    const h = withEvidence({ title: "Netflix receipt #INV-77 2026" });
    expect(ownedPlan(h, { vendor: "Netflix", orderRefs: ["INV-77"] }).state).toBe("same");
  });

  it("a price change is news about the plan already held", () => {
    expect(ownedPlan(s, { ...netflix, amountMinor: 2599, signals: ["price_change"] }).state).toBe("same");
  });

  it("a receipt number already on file means the same plan, whatever the price", () => {
    const h = withEvidence({ title: "Netflix receipt #INV-77 2026" });
    expect(ownedPlan(h, { ...netflix, amountMinor: 2599, orderRefs: ["inv-77"] }).state).toBe("same");
    expect(ownedPlan(h, { ...netflix, amountMinor: 2599, orderRefs: ["INV-78"] }).state).toBe("other_plan");
  });

  it("a receipt date that matches a record counts only when that record's price is compatible", () => {
    const h = withEvidence({ extracted: { purchaseDate: "2026-10-05", amountMinor: 1299 } });
    expect(ownedPlan(h, { ...netflix, amountMinor: 1300, dates: ["2026-10-05"] }).state).toBe("same");
    expect(ownedPlan(h, { ...netflix, amountMinor: 2599, dates: ["2026-10-05"] }).state).toBe("other_plan");
  });

  it("a ward or document from the same company is not told apart by price", () => {
    const ward = s.possessions.find((p) => p.kind === "ward")!;
    expect(ownedPlan(s, { vendor: ward.name, amountMinor: 999999 }).state).toBe("same");
  });
});

describe("queuedPlan", () => {
  it("is true for a haunt at the same price, or when the price is unknown on either side", () => {
    expect(queuedPlan(s, { vendor: "Canva", amountMinor: 1299, currency: "USD" })).toBe(true);
    expect(queuedPlan(s, { vendor: "Canva" })).toBe(true);
    expect(queuedPlan(s, { vendor: "Hulu", amountMinor: 1799 })).toBe(false);
  });
  it("a different price from the same company is another plan, not the one already waiting", () => {
    expect(queuedPlan(s, { vendor: "Canva", amountMinor: 2999, currency: "USD" })).toBe(false);
  });
});
