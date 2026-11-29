import { describe, expect, it } from "vitest";
import { analyzeStatement, detectRecurring, normalizeMerchant, parseCsv, parseDate, readCharges } from "@/lib/evidence/csv";

const STATEMENT = `Date,Description,Amount
2026-06-04,NETFLIX.COM 8005551234 CA,-15.49
2026-07-04,NETFLIX.COM 8005551234 CA,-15.49
2026-08-04,NETFLIX.COM 8005551234 CA,-15.49
2026-09-05,NETFLIX.COM 8005551234 CA,-15.49
2026-06-11,SPOTIFY P1A2B3C,-11.99
2026-07-11,SPOTIFY P4D5E6F,-11.99
2026-08-11,SPOTIFY P7G8H9I,-11.99
2026-06-02,WHOLE FOODS #123,-84.20
2026-06-09,WHOLE FOODS #123,-31.77
2026-06-20,WHOLE FOODS #123,-120.05
2026-07-02,SHELL OIL 5551,-45.00
2026-08-14,ACME GYM ANNUAL FEE,-240.00
2027-08-14,ACME GYM ANNUAL FEE,-240.00
2026-06-15,PAYROLL ACME CORP,2500.00
2026-09-01,"AMAZON ""PRIME"" MEMBERSHIP, US",-14.99
2026-10-01,"AMAZON ""PRIME"" MEMBERSHIP, US",-14.99
`;

describe("parseCsv", () => {
  it("handles quotes, escaped quotes and embedded commas", () => {
    const rows = parseCsv('a,b\n"x, y","say ""hi"""\n');
    expect(rows[1]).toEqual(["x, y", 'say "hi"']);
  });
  it("detects semicolons and tabs and strips a BOM", () => {
    expect(parseCsv("\uFEFFa;b\n1;2")[0]).toEqual(["a", "b"]);
    expect(parseCsv("a\tb\n1\t2")[1]).toEqual(["1", "2"]);
  });
  it("skips blank lines and survives CRLF", () => {
    expect(parseCsv("a,b\r\n\r\n1,2\r\n")).toHaveLength(2);
  });
});

describe("parseDate", () => {
  it("reads ISO, and day-first only when unambiguous", () => {
    expect(parseDate("2026-03-04")?.toISOString().slice(0, 10)).toBe("2026-03-04");
    expect(parseDate("03/04/2026")?.toISOString().slice(0, 10)).toBe("2026-03-04"); // month first by default
    expect(parseDate("25/03/2026")?.toISOString().slice(0, 10)).toBe("2026-03-25");
    expect(parseDate("31/02/2026")).toBeNull();
    expect(parseDate("not a date")).toBeNull();
  });
});

describe("readCharges", () => {
  it("keeps outflows, drops credits, and counts what it skipped", () => {
    const { charges, skipped } = readCharges(parseCsv(STATEMENT));
    expect(charges.some((c) => /PAYROLL/.test(c.description))).toBe(false);
    expect(skipped).toBe(1);
    expect(charges).toHaveLength(15);
  });

  it("treats all-positive statements as outflows, and respects a credit column", () => {
    const r = readCharges(parseCsv("Date,Description,Debit,Credit\n2026-01-01,Hulu,12.99,\n2026-01-02,Refund,,5.00"));
    expect(r.charges).toHaveLength(1);
    expect(r.charges[0].amountMinor).toBe(1299);
  });

  it("reads European number formats", () => {
    const r = readCharges(parseCsv("Date;Merchant;Amount\n2026-01-01;Dienst;-1.234,56"));
    expect(r.charges[0].amountMinor).toBe(123456);
  });

  it("explains a file it cannot understand instead of guessing", () => {
    expect(readCharges(parseCsv("foo,bar\n1,2")).error).toMatch(/date, description and amount/);
    expect(readCharges([]).error).toMatch(/no rows/);
  });
});

describe("detectRecurring", () => {
  const found = analyzeStatement(STATEMENT).candidates;
  const byName = (n: string) => found.find((c) => c.vendor.toLowerCase().includes(n));

  it("finds monthly, yearly and quoted-name subscriptions", () => {
    expect(byName("netflix")).toMatchObject({ amountMinor: 1549, cycle: "monthly", occurrences: 4 });
    expect(byName("spotify")).toMatchObject({ amountMinor: 1199, cycle: "monthly", occurrences: 3 });
    expect(byName("acme gym")).toMatchObject({ amountMinor: 24000, cycle: "yearly" });
    expect(byName("amazon")).toMatchObject({ amountMinor: 1499, cycle: "monthly" });
  });

  it("ignores groceries, fuel, and one-offs", () => {
    expect(byName("whole foods")).toBeUndefined();
    expect(byName("shell")).toBeUndefined();
    expect(found).toHaveLength(4);
  });

  it("needs at least two charges at a regular interval", () => {
    expect(detectRecurring([{ date: new Date("2026-01-01"), description: "Solo Service", amountMinor: 999 }])).toEqual([]);
    const irregular = [1, 9, 40].map((d) => ({ date: new Date(Date.UTC(2026, 0, d)), description: "Random Shop", amountMinor: 999 }));
    expect(detectRecurring(irregular)).toEqual([]);
  });

  it("sorts the biggest drains first", () => {
    expect(found[0].vendor).toMatch(/Acme Gym/);
  });
});

describe("normalizeMerchant", () => {
  it("collapses processor noise to the merchant", () => {
    expect(normalizeMerchant("NETFLIX.COM 8005551234 CA")).toBe("netflix");
    expect(normalizeMerchant("SPOTIFY P1A2B3C")).toBe("spotify");
    expect(normalizeMerchant("SPOTIFY P9Z8Y7X")).toBe(normalizeMerchant("SPOTIFY P1A2B3C"));
    expect(normalizeMerchant("SQ *BLUE BOTTLE 123")).toBe("blue bottle");
  });
});
