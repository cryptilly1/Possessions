import { describe, expect, it } from "vitest";
import { applyPreset, buildPatch, buildPossession, emptyValues, presetsFor, valuesFromPossession } from "@/lib/summon";
import { buildSeed } from "@/lib/seed";

const NOW = new Date("2026-11-29T12:00:00.000Z");
const v = (over = {}) => ({ ...emptyValues(NOW), ...over });

describe("buildPossession: feeder", () => {
  it("builds a valid feeder with money in minor units", () => {
    const r = buildPossession("feeder", "streaming", v({ name: "Netflix", amount: "15.49", startedAt: "2026-10-01" }), "USD");
    expect(r.ok).toBe(true);
    if (r.ok && r.value.kind === "feeder") {
      expect(r.value.amountMinor).toBe(1549);
      expect(r.value.startedAt).toBe("2026-10-01T00:00:00.000Z");
      expect(r.value.lastUsedAt).toBeNull();
    }
  });

  it("explains every invalid field", () => {
    const r = buildPossession("feeder", "streaming", v({ name: " ", amount: "abc", startedAt: "nope", cancelUrl: "netflix.com" }), "USD");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(["amount", "cancelUrl", "name", "startedAt"]);
  });

  it("rejects a zero price", () => {
    const r = buildPossession("feeder", "other", v({ name: "X", amount: "0" }), "USD");
    expect(r.ok).toBe(false);
  });
});

describe("buildPossession: ward, license, relic", () => {
  it("computes ward expiry from duration", () => {
    const r = buildPossession("ward", "electronics", v({ name: "Laptop", startsAt: "2026-01-31", durationMonths: "12" }), "USD");
    expect(r.ok && r.value.kind === "ward" && r.value.expiresAt).toBe("2027-01-31T00:00:00.000Z");
  });

  it("prefers an explicit expiry and flags a lapsed ward", () => {
    const r = buildPossession("ward", "electronics", v({ name: "Old TV", startsAt: "2020-01-01", expiresAt: "2021-01-01" }), "USD");
    expect(r.ok && r.value.kind === "ward" && r.value.status).toBe("expired");
  });

  it("requires a license expiry", () => {
    expect(buildPossession("license", "passport", v({ name: "Passport" }), "USD").ok).toBe(false);
    expect(buildPossession("license", "passport", v({ name: "Passport", expiresAt: "2030-05-05" }), "USD").ok).toBe(true);
  });

  it("allows a relic without an expiry", () => {
    expect(buildPossession("relic", "contract", v({ name: "Lease" }), "USD").ok).toBe(true);
  });
});

describe("edit round trip", () => {
  it("maps a possession to form values and back to a patch without touching history", () => {
    const adobe = buildSeed(NOW).possessions.find((p) => p.id === "feeder_adobe")!;
    const values = valuesFromPossession(adobe);
    expect(values.amount).toBe("19.99");
    const r = buildPatch(adobe, { ...values, amount: "24.99" }, "USD");
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.value).toMatchObject({ amountMinor: 2499 });
      expect(r.value).not.toHaveProperty("priceHistory");
      expect(r.value).not.toHaveProperty("kind");
    }
  });
});

describe("presets", () => {
  it("fills the form without losing typed values", () => {
    const [netflix] = presetsFor("feeder", "streaming");
    const out = applyPreset(v({ notes: "family" }), netflix);
    expect(out).toMatchObject({ name: "Netflix", amount: "15.49", notes: "family" });
    expect(presetsFor("ward", "furniture")).toEqual([]);
  });
});

import { fieldsToSummonValues } from "@/lib/summon";

describe("fieldsToSummonValues", () => {
  const today = new Date("2026-11-29T12:00:00Z");

  it("fills a feeder from a subscription receipt", () => {
    const r = fieldsToSummonValues(
      { vendor: "Northwind Streaming", productName: "Premium Family", amountMinor: 1499, currency: "USD", cycle: "monthly", purchaseDate: "2026-03-04T00:00:00.000Z", renewalDate: "2026-12-04T00:00:00.000Z" },
      today,
    );
    expect(r.kind).toBe("feeder");
    expect(r.values).toMatchObject({ name: "Northwind Streaming Premium Family", amount: "14.99", cycle: "monthly", startedAt: "2026-03-04", nextRenewalAt: "2026-12-04" });
    expect(buildPossession(r.kind, r.subtype, r.values, "USD").ok).toBe(true);
  });

  it("fills a ward from a product receipt, with warranty length", () => {
    const r = fieldsToSummonValues(
      { vendor: "Contoso Electronics", productName: "Aurora 15 Laptop", amountMinor: 114900, purchaseDate: "2026-02-11T00:00:00.000Z", warrantyMonths: 24, serial: "SN7Q-44920-KM", model: "AU15-X2" },
      today,
    );
    expect(r.kind).toBe("ward");
    expect(r.subtype).toBe("electronics");
    expect(r.values).toMatchObject({ serial: "SN7Q-44920-KM", model: "AU15-X2", durationMonths: "24", startsAt: "2026-02-11", expiresAt: "" });
    const built = buildPossession(r.kind, r.subtype, r.values, "USD");
    expect(built.ok && built.value.kind === "ward" && built.value.expiresAt).toBe("2028-02-11T00:00:00.000Z");
  });

  it("does not repeat the vendor in the name, and falls back sensibly", () => {
    expect(fieldsToSummonValues({ vendor: "Adobe", productName: "Adobe Creative Cloud" }, today).values.name).toBe("Adobe Creative Cloud");
    expect(fieldsToSummonValues({ vendor: "Acme" }, today).values.name).toBe("Acme");
    expect(fieldsToSummonValues({ vendor: "Acme", cycle: "yearly" }, today).kind).toBe("feeder");
    expect(fieldsToSummonValues({ vendor: "Acme" }, today).kind).toBe("relic");
    expect(fieldsToSummonValues({}, today).values.name).toBe("");
  });

  it("uses a ward's renewal date as its expiry when there is no warranty length", () => {
    const r = fieldsToSummonValues({ suggestedKind: "ward", renewalDate: "2027-05-01T00:00:00.000Z", vendor: "Acme" }, today);
    expect(r.values.expiresAt).toBe("2027-05-01");
  });
});
