// @vitest-environment jsdom
import { createRequire } from "node:module";
import { beforeAll, describe, expect, it } from "vitest";

const require = createRequire(import.meta.url);
const { collectFacts, detectPage } = require("../../extension/detect.js") as {
  collectFacts: (doc: Document, loc: Location) => Record<string, unknown> & { prices: string };
  detectPage: (f: Record<string, unknown>, o?: { manual?: boolean }) => null | { amountMinor?: number; cycle?: string };
};

// jsdom has no innerText. This is a stand-in: the text of an element, with a space between child elements.
beforeAll(() => {
  const text = (n: Node): string => (n.nodeType === 3 ? n.nodeValue ?? "" : Array.from(n.childNodes).map(text).join((n as Element).children?.length ? " " : ""));
  Object.defineProperty(HTMLElement.prototype, "innerText", {
    configurable: true,
    get() {
      return text(this as Node).replace(/\s+/g, " ").trim();
    },
  });
});

// The "Start Max" checkout: every label sits in its own element, apart from its figure.
const MAX_CHECKOUT = `
  <h1>Start Max</h1>
  <p>Your first 30 days are free. Complete checkout, then install to activate your plan.</p>
  <div><span>Max plan</span><span>$10 per seat / month</span></div>
  <div><span>Included allowance</span><span>$50 per seat / month</span></div>
  <div><span>Seats</span><span>1</span></div>
  <div><span>Due today</span><span>$0</span></div>
  <div><span>After 30 days</span><span>$10 / month</span></div>
  <p>Every seat gets the same included allowance. Billed monthly, and you can add or remove seats later.</p>
  <button>Start my free month</button>`;

describe("collectFacts on a page where labels and figures are separate elements", () => {
  it("keeps each figure with its label", () => {
    document.body.innerHTML = MAX_CHECKOUT;
    const facts = collectFacts(document, { href: "https://checkout.example.com/subscribe/max" } as Location);
    expect(facts.prices).toContain("Included allowance $50 per seat / month");
    expect(facts.prices).toContain("After 30 days $10 / month");
  });

  it("reads $10 a month, not the $50 allowance, whether you press the button or not", () => {
    document.body.innerHTML = MAX_CHECKOUT;
    const facts = collectFacts(document, { href: "https://checkout.example.com/subscribe/max" } as Location);
    expect(detectPage(facts, { manual: true })).toMatchObject({ amountMinor: 1000, cycle: "monthly" });
    expect(detectPage(facts)).toMatchObject({ amountMinor: 1000, cycle: "monthly" });
  });

  it("does not merge a row of several plans into one snippet", () => {
    document.body.innerHTML = `<div><div><span>Basic</span><span>$5 per month</span></div><div><span>Pro</span><span>$12 per month</span></div></div>`;
    const facts = collectFacts(document, { href: "https://x.example.com/subscribe" } as Location);
    expect(facts.prices).toContain("$5 per month");
    expect(facts.prices).not.toMatch(/\$5 per month.*\$12 per month.*\|\s*$/);
    expect(facts.prices.split(" | ").every((s) => (s.match(/\$\d/g) ?? []).length === 1)).toBe(true);
  });
});
