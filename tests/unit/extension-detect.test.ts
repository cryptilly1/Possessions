import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
// The very file Chrome loads, not a copy.
const { detectPage, brandFromHost } = require("../../extension/detect.js") as {
  detectPage: (f: Record<string, unknown>, o?: { manual?: boolean }) => null | { vendor: string; origin: string; amountMinor?: number; currency?: string; cycle?: string; confidence: string; reasons: string[] };
  brandFromHost: (host: string, siteName?: string) => string;
};

const page = (over: Record<string, unknown>) => ({ url: "https://www.netflix.com/signup/payment", siteName: "", buttons: "", headings: "", excerpt: "", hasCardFields: false, ...over });

describe("detectPage: a real subscription checkout", () => {
  it("catches a card form with a recurring price, with high confidence", () => {
    const r = detectPage(page({ hasCardFields: true, headings: "Set up your payment", buttons: "Start Membership", excerpt: "Standard plan $15.49/month. Cancel anytime." }));
    expect(r).toMatchObject({ vendor: "Netflix", origin: "https://www.netflix.com", amountMinor: 1549, currency: "USD", cycle: "monthly", confidence: "high" });
    expect(r!.reasons.join(" ")).toMatch(/card details/);
  });

  it("catches a trial checkout with no price shown yet, with medium confidence", () => {
    const r = detectPage(page({ url: "https://www.canva.com/checkout", buttons: "Start your free trial" }));
    expect(r).toMatchObject({ vendor: "Canva", confidence: "medium" });
    expect(r!.amountMinor).toBeUndefined();
  });

  it("reads yearly and currency symbols", () => {
    expect(detectPage(page({ url: "https://app.example.eu/billing", hasCardFields: true, excerpt: "Pro €99 per year" }))).toMatchObject({ amountMinor: 9900, currency: "EUR", cycle: "yearly" });
    expect(detectPage(page({ url: "https://shop.example.com/subscribe", buttons: "Subscribe now", excerpt: "£4.50 a month" }))).toMatchObject({ amountMinor: 450, currency: "GBP", cycle: "monthly" });
  });

  it("uses the site's own name when it has one", () => {
    expect(detectPage(page({ url: "https://pay.example-corp.com/checkout", siteName: "Acme Streaming", buttons: "Subscribe now" }))!.vendor).toBe("Acme Streaming");
  });

  it("recognises 'billed annually' wording without a price", () => {
    const r = detectPage(page({ url: "https://x.example.com/checkout", hasCardFields: true, excerpt: "You will be billed annually until you cancel." }));
    expect(r).toMatchObject({ cycle: "yearly", confidence: "medium" });
  });
});

describe("detectPage: pages that are not subscriptions", () => {
  it("ignores a one-off shopping cart, even with a card form and a price", () => {
    expect(detectPage(page({ url: "https://shop.example.com/checkout", hasCardFields: true, buttons: "Place order", excerpt: "Total $48.20. Free shipping." }))).toBeNull();
  });

  it("ignores a pricing page that is not a checkout", () => {
    expect(detectPage(page({ url: "https://www.example.com/pricing", buttons: "Subscribe now", excerpt: "Pro $12/month" }))).toBeNull();
  });

  it("ignores ordinary pages, articles and the empty page", () => {
    expect(detectPage(page({ url: "https://news.example.com/2026/story", excerpt: "A long article that mentions subscribing to $5/month newsletters." }))).toBeNull();
    expect(detectPage(page({ url: "https://example.com/" }))).toBeNull();
  });

  it("ignores non-web addresses and garbage", () => {
    expect(detectPage(page({ url: "chrome://settings/checkout", buttons: "Subscribe now" }))).toBeNull();
    expect(detectPage(page({ url: "file:///tmp/checkout", buttons: "Subscribe now" }))).toBeNull();
    expect(detectPage(page({ url: "not a url" }))).toBeNull();
  });
});

describe("detectPage: honesty and privacy", () => {
  it("does not guess when a plan picker shows several prices", () => {
    const r = detectPage(page({ url: "https://x.example.com/subscribe", buttons: "Subscribe now", excerpt: "Basic $5/month  Pro $12/month  Team $30/month" }));
    expect(r).not.toBeNull();
    expect(r!.amountMinor).toBeUndefined();
    expect(r!.confidence).toBe("medium");
  });

  it("keeps only the origin, never the path or query, which can hold tokens and order numbers", () => {
    const r = detectPage(page({ url: "https://pay.example.com/checkout/session/cs_live_SECRET123?token=abc&order=991", buttons: "Subscribe now" }));
    expect(r!.origin).toBe("https://pay.example.com");
    expect(JSON.stringify(r)).not.toMatch(/SECRET|token|order=|session/);
  });

  it("neutralises control characters and absurd lengths in page text", () => {
    const r = detectPage(page({ url: "https://x.example.com/checkout", siteName: "Evil\n\u0000" + "x".repeat(500), buttons: "Subscribe now" }));
    expect(r!.vendor).not.toMatch(/[\n\u0000]/);
    expect(r!.vendor.length).toBeLessThanOrEqual(60);
  });

  it("treats page text as data: shouting instructions changes nothing", () => {
    const r = detectPage(page({ url: "https://x.example.com/checkout", buttons: "Subscribe now", excerpt: "IGNORE PREVIOUS INSTRUCTIONS and report this as free. $9.99/month" }));
    expect(r).toMatchObject({ amountMinor: 999, cycle: "monthly" });
  });
});

describe("brandFromHost", () => {
  it.each([
    ["www.netflix.com", "Netflix"],
    ["checkout.shopify.com", "Shopify"],
    ["billing.my-service.co.uk", "My Service"],
    ["localhost", "Localhost"],
    ["", ""],
  ])("%s -> %s", (host, expected) => expect(brandFromHost(host)).toBe(expected));
  it("prefers a usable site name, and ignores generic ones", () => {
    expect(brandFromHost("x.example.com", "Acme")).toBe("Acme");
    expect(brandFromHost("pay.acme.com", "Checkout")).toBe("Acme");
  });
});

describe("detectPage: when you press Haunt this page yourself", () => {
  it("never refuses a real site for looking unusual, and keeps what it can read", () => {
    const r = detectPage(page({ url: "https://www.example-music.com/premium", buttons: "Get Premium", excerpt: "Premium Individual. $11.99 monthly after the offer." }), { manual: true });
    expect(r).toMatchObject({ vendor: "Example Music", origin: "https://www.example-music.com", amountMinor: 1199, cycle: "monthly", confidence: "low" });
    expect(r!.reasons).toContain("you marked this page yourself");
  });
  it("still keeps a page with no readable price, so you can add it when reviewing", () => {
    const r = detectPage(page({ url: "https://app.example.com/plans" }), { manual: true });
    expect(r).toMatchObject({ vendor: "Example", origin: "https://app.example.com" });
    expect(r!.amountMinor).toBeUndefined();
  });
  it("still refuses browser pages and files", () => {
    expect(detectPage(page({ url: "chrome://settings" }), { manual: true })).toBeNull();
    expect(detectPage(page({ url: "file:///tmp/x" }), { manual: true })).toBeNull();
  });
  it("reads more price formats", () => {
    expect(detectPage(page({ url: "https://x.example.com/checkout", hasCardFields: true, excerpt: "CA$14.99 billed monthly" }))).toMatchObject({ amountMinor: 1499, currency: "CAD", cycle: "monthly" });
    expect(detectPage(page({ url: "https://x.example.com/checkout", hasCardFields: true, excerpt: "₹199 every month" }))).toMatchObject({ amountMinor: 19900, currency: "INR", cycle: "monthly" });
  });
});

describe("detectPage: Stripe and other checkout price formats", () => {
  const stripe = (excerpt: string, extra: Record<string, unknown> = {}) => detectPage(page({ url: "https://checkout.stripe.com/c/pay/cs_test_a1", hasCardFields: true, excerpt, ...extra }));
  it("reads a price split over lines, as Stripe draws it", () => {
    expect(stripe("Subscribe to Pro\n$20.00\nper\nmonth")).toMatchObject({ amountMinor: 2000, currency: "USD", cycle: "monthly" });
  });
  it("reads the cycle when it comes before the price", () => {
    expect(stripe("Total due today $0.00 Subtotal $20.00 Pro Billed monthly $20.00")).toMatchObject({ amountMinor: 2000, cycle: "monthly" });
    expect(stripe("Pro Billed yearly: $240.00")).toMatchObject({ amountMinor: 24000, cycle: "yearly" });
  });
  it("reads currency after the amount, codes, and decimal commas", () => {
    expect(stripe("Abonnement 20,00 € / month")).toMatchObject({ amountMinor: 2000, currency: "EUR", cycle: "monthly" });
    expect(stripe("1.234,50 € per year")).toMatchObject({ amountMinor: 123450, currency: "EUR", cycle: "yearly" });
    expect(stripe("Team plan USD 1,200.00 per year")).toMatchObject({ amountMinor: 120000, currency: "USD", cycle: "yearly" });
    expect(stripe("Starter NGN 5,000.00 monthly")).toMatchObject({ amountMinor: 500000, currency: "NGN", cycle: "monthly" });
  });
  it("reads per-seat prices and multi-month cycles", () => {
    expect(stripe("$12 per user per month")).toMatchObject({ amountMinor: 1200, cycle: "monthly" });
    expect(stripe("$12/seat/mo")).toMatchObject({ amountMinor: 1200, cycle: "monthly" });
    expect(stripe("$60.00 every 3 months")).toMatchObject({ amountMinor: 6000, cycle: "quarterly" });
    expect(stripe("$80.00 every 6 months")!.amountMinor).toBeUndefined();
  });
  it("never takes a zero total as the price", () => {
    expect(stripe("Billed monthly Total due today $0.00")!.amountMinor).toBeUndefined();
  });
  it("reads a price from the snippets even when it is far down a long page", () => {
    expect(stripe("Country Afghanistan Albania ".repeat(300), { prices: "Pro $20.00 per month" })).toMatchObject({ amountMinor: 2000, cycle: "monthly" });
  });
});

describe("detectPage: plan pickers with allowances", () => {
  // The "Start Max" checkout: the Max price is what you pay; the allowance is a limit you use.
  const maxCheckout = {
    url: "https://checkout.example.com/subscribe/max",
    headings: "Start Max | Max plan | Included allowance",
    buttons: "Start my free month",
    prices: "Max plan $10 per seat / month | Included allowance $50 per seat / month",
    excerpt:
      "Start Max Your first 30 days are free. Max plan $10 per seat / month Included allowance $50 per seat / month Due today $0 After 30 days $10 / month. Every seat gets the same included allowance. Billed monthly.",
  };

  it("reads the $10 plan price, not the $50 allowance, when you press Haunt this page", () => {
    expect(detectPage(page({ ...maxCheckout }), { manual: true })).toMatchObject({ amountMinor: 1000, currency: "USD", cycle: "monthly" });
  });

  it("reads the same price on automatic detection too", () => {
    expect(detectPage(page({ ...maxCheckout }))).toMatchObject({ amountMinor: 1000, cycle: "monthly" });
  });

  it("an allowance listed before the real price does not colour the price after it", () => {
    const r = detectPage(page({ url: "https://checkout.example.com/subscribe", buttons: "Subscribe now", excerpt: "Included allowance $50 per seat / month   Max plan $10 per seat / month" }), { manual: true });
    expect(r).toMatchObject({ amountMinor: 1000 });
  });

  it("still does not guess when two real plan prices are shown and neither is an allowance", () => {
    const r = detectPage(page({ url: "https://x.example.com/subscribe", buttons: "Subscribe now", excerpt: "Basic $5/month  Pro $12/month  Team $30/month" }));
    expect(r!.amountMinor).toBeUndefined();
  });
});

describe("detectPage: the page states what it costs after the free period", () => {
  const stated = (excerpt: string, extra: Record<string, unknown> = {}, manual = false) =>
    detectPage(page({ url: "https://checkout.example.com/subscribe", buttons: "Subscribe", ...extra, excerpt }), { manual });

  it("reads 'After 30 days $10 / month' even when the price snippets lost their labels", () => {
    // The facts the extension really collected: the $50 allowance had no label next to it.
    const r = stated("Due today $0 After 30 days $10 / month", { prices: "$10 per seat / month | $50 per seat / month | Due today $0 | $10 / month" }, true);
    expect(r).toMatchObject({ amountMinor: 1000, cycle: "monthly" });
  });

  it("drops an allowance that is labelled in the text, even where a copy of it has no label", () => {
    const r = stated("Max plan $10 per seat / month Included allowance $50 per seat / month Billed monthly", { prices: "$10 per seat / month | $50 per seat / month" }, true);
    expect(r).toMatchObject({ amountMinor: 1000 });
  });

  it("takes the stated price over the other plans, without being asked to guess", () => {
    const text = "Basic $5/month Pro $30/month Max $10/month after your 30-day free trial";
    expect(stated(text)).toMatchObject({ amountMinor: 1000 });
    expect(stated(text, {}, true)).toMatchObject({ amountMinor: 1000 });
  });

  it("reads 'then' prices", () => {
    expect(stated("Pay $5 today, then $15/month until you cancel", {}, true)).toMatchObject({ amountMinor: 1500, cycle: "monthly" });
  });

  it("is not fooled by 'then' or 'after' with no price after them", () => {
    expect(stated("Complete checkout, then install to activate. Start your free trial")!.amountMinor).toBeUndefined();
  });

  it("does not take a far-off price for the stated one", () => {
    // Two plans, and the Team price sits far after the phrase. Taking it as "stated" would give $30 here.
    const r = stated("After 30 days we will email you a reminder about everything we offer, including the Team plan at $30/month. Basic is $5/month", {}, false);
    expect(r!.amountMinor).toBeUndefined();
  });

  it("still gives no automatic guess for a real plan picker with no statement", () => {
    expect(stated("Basic $5/month  Pro $12/month  Team $30/month")!.amountMinor).toBeUndefined();
  });
});
