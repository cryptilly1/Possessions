import { describe, expect, it } from "vitest";
import { ownedVendor, queuedVendor } from "@/lib/domain/known-vendor";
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
