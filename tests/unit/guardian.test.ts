import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { describe, expect, it } from "vitest";
import atlas from "@/grimoire/atlas.json";
import { parseProtection, parseProtectionsMessage, protectionPlan } from "@/lib/guardian/protocol";

const require = createRequire(import.meta.url);
// The very file Chrome loads on checkout pages.
type Assessment = {
  vendor: string;
  trialDays: number;
  trialEndsAt?: string;
  firstChargeAt: string;
  remindAt: string;
  warnings: { kind: string; text: string }[];
  exit: null | { difficulty: number; steps: string[]; cancelUrl: string; patterns: string[] };
  canProtect: boolean;
  amountMinor?: number;
};
const g = require("../../extension/guardian.js") as {
  assess(c: object, excerpt: string, entry: unknown, now?: string): Assessment;
  lookup(g: unknown[], vendor: string, origin: string): { id: string } | null;
  protection(a: Assessment, seed?: string): Record<string, unknown>;
  trialDays(t: string): number;
};

const NOW = "2026-11-29T12:00:00.000Z";
const northwind = { vendor: "Northwind Streaming", origin: "http://localhost:3100", amountMinor: 1499, currency: "USD", cycle: "monthly" };

describe("the Ward at the door", () => {
  it("reads trial lengths the way checkouts write them", () => {
    expect(g.trialDays("Start with a 7-day free trial")).toBe(7);
    expect(g.trialDays("Free for 14 days, then $9.99/month")).toBe(14);
    expect(g.trialDays("1 month free trial")).toBe(30);
    expect(g.trialDays("Try our free trial")).toBe(-1);
    expect(g.trialDays("Billed monthly")).toBe(0);
  });

  it("tells you the first charge date, the yearly cost, and how hard leaving is", () => {
    const entry = g.lookup(atlas.vendors, northwind.vendor, northwind.origin);
    const a = g.assess(northwind, "Start with a 7-day free trial. Billed monthly after that. Cancel anytime.", entry, NOW);
    expect(a.trialEndsAt).toBe("2026-12-06T12:00:00.000Z");
    const text = a.warnings.map((w) => w.text).join(" | ");
    expect(text).toContain("Free for 7 days. The first charge of $14.99 lands on Dec 6, 2026");
    expect(text).toContain("$14.99 every month is $179.88 a year.");
    expect(text).toContain("It renews by itself until you cancel.");
    expect(text).toContain("Leaving is hard here (4 of 5)");
    expect(a.exit?.patterns).toContain("Confirmshaming");
    // Two days before the first charge.
    expect(a.remindAt).toBe("2026-12-04T12:00:00.000Z");
    expect(a.canProtect).toBe(true);
  });

  it("finds a vendor's page by its domain before its name", () => {
    expect(g.lookup(atlas.vendors, "Some Other Name", "https://www.netflix.com")?.id).toBe("netflix");
    expect(g.lookup(atlas.vendors, "Spotify", "https://example.com")?.id).toBe("spotify-premium");
    expect(g.lookup(atlas.vendors, "Nobody", "https://evilnetflix.com")).toBeNull();
  });

  it("will not protect what it cannot price", () => {
    const a = g.assess({ ...northwind, amountMinor: undefined }, "", null, NOW);
    expect(a.canProtect).toBe(false);
    expect(a.exit).toBeNull();
  });

  it("hands the House a protection it accepts, and the House turns it into a feeder and a ritual", () => {
    const entry = g.lookup(atlas.vendors, northwind.vendor, northwind.origin);
    const a = g.assess(northwind, "7-day free trial", entry, NOW);
    const p = parseProtection(g.protection(a, "abc123"));
    expect(p).toMatchObject({ id: "prot_abc123", vendor: "Northwind Streaming", amountMinor: 1499, cancelUrl: "/demo-store/account", difficulty: 4 });
    const plan = protectionPlan(p!, new Date(NOW));
    expect(plan.feeder).toMatchObject({ kind: "feeder", name: "Northwind Streaming", trialEndsAt: "2026-12-06T12:00:00.000Z", nextRenewalAt: "2026-12-06T12:00:00.000Z", cancelUrl: "/demo-store/account" });
    expect(plan.ritual).toMatchObject({ dueAt: "2026-12-04T12:00:00.000Z", category: "money" });
    expect(plan.ritual.label).toContain("before the trial turns into a charge");
  });

  it("refuses hostile protections", () => {
    const base = { id: "prot_abc123", vendor: "X", origin: "https://x.com", amountMinor: 100, remindAt: NOW };
    expect(parseProtection(base)).not.toBeNull();
    expect(parseProtection({ ...base, origin: "https://x.com/path?token=1" })).toBeNull();
    expect(parseProtection({ ...base, amountMinor: -5 })).toBeNull();
    expect(parseProtection({ ...base, cancelUrl: "javascript:alert(1)" })?.cancelUrl).toBeUndefined();
    expect(parseProtection({ ...base, cancelUrl: "//evil.com" })?.cancelUrl).toBeUndefined();
    const m = parseProtectionsMessage({ type: "possession:protections", version: 1, protections: [base, { id: "prot_bad" }] });
    expect(m?.receivedIds).toEqual(["prot_abc123", "prot_bad"]);
    expect(m?.items).toHaveLength(1);
  });
});

describe("the extension's copy of the Grimoire", () => {
  it("matches grimoire/atlas.json (run npm run grimoire:sync)", () => {
    const copy = JSON.parse(readFileSync(path.resolve(__dirname, "../../extension/grimoire.json"), "utf8"));
    expect(copy.vendors).toEqual(atlas.vendors);
    expect(copy.updated).toBe(atlas.updated);
  });
});

describe("trial length wording on a checkout page", () => {
  it("reads 'Your first 30 days are free' as a 30-day trial", () => {
    expect(g.trialDays("Start Max Your first 30 days are free. Complete checkout.")).toBe(30);
  });
  it("reads 'Start my free month' as a month's trial", () => {
    expect(g.trialDays("Start my free month. You'll finish checkout on Stripe.")).toBe(30);
  });
  it("keeps the older wording working", () => {
    expect(g.trialDays("Try 14 days free")).toBe(14);
    expect(g.trialDays("7-day free trial")).toBe(7);
    expect(g.trialDays("Start your free trial")).toBe(-1);
    expect(g.trialDays("Pay $10 a month")).toBe(0);
  });
});
