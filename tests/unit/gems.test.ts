import { describe, expect, it } from "vitest";
import { arcPositions, gemsFor } from "@/lib/cauldron/gems";
import { gemCount } from "@/lib/cauldron/machine";

describe("gemsFor", () => {
  const fields = {
    vendor: "Contoso Electronics", productName: "Aurora 15 Laptop", amountMinor: 114900, currency: "USD",
    purchaseDate: "2026-02-11T00:00:00.000Z", warrantyMonths: 24, serial: "SN7Q", model: "AU15-X2", suggestedKind: "ward" as const,
  };

  it("makes one formatted gem per fact, in receipt order", () => {
    const g = gemsFor(fields);
    expect(g.map((x) => x.key)).toEqual(["vendor", "productName", "amountMinor", "purchaseDate", "warrantyMonths", "model", "serial"]);
    expect(g.find((x) => x.key === "amountMinor")?.value).toBe("$1,149.00");
    expect(g.find((x) => x.key === "warrantyMonths")?.value).toBe("24 months");
    expect(g.find((x) => x.key === "purchaseDate")?.value).toBe("Feb 11, 2026");
  });

  it("agrees with the state machine about how many gems fly", () => {
    expect(gemsFor(fields)).toHaveLength(gemCount(fields));
    expect(gemsFor({ vendor: "A", amountMinor: 100, cycle: "monthly" })).toHaveLength(gemCount({ vendor: "A", amountMinor: 100, cycle: "monthly" }));
  });

  it("uses the House currency when the document had none", () => {
    expect(gemsFor({ amountMinor: 1999 }, "NGN")[0].value).toContain("19.99");
    expect(gemsFor(null)).toEqual([]);
  });
});

describe("arcPositions", () => {
  it("spreads gems above the pot, inside the scene, without stacking", () => {
    const pts = arcPositions(7, 0.5, 0.62);
    expect(pts).toHaveLength(7);
    for (const p of pts) {
      expect(p.x).toBeGreaterThan(5);
      expect(p.x).toBeLessThan(95);
      expect(p.y).toBeGreaterThan(0);
      expect(p.y).toBeLessThan(62);
    }
    const keys = new Set(pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`));
    expect(keys.size).toBe(7);
    expect(arcPositions(0, 0.5, 0.6)).toEqual([]);
    expect(arcPositions(1, 0.5, 0.6)[0].x).toBeCloseTo(50, 0);
  });
});
