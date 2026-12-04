import { describe, expect, it } from "vitest";
import { classifyMailbox, orderRefsOf, parseAmount, senderDomain, tidy, totalOf, vendorOf, type MailMessage } from "@/lib/seance/classify";
import { mockMailbox } from "@/lib/seance/mock-mailbox";

const NOW = new Date("2026-11-29T12:00:00.000Z");
const find = (list: ReturnType<typeof classifyMailbox>, vendor: string) => list.find((c) => c.vendor.toLowerCase() === vendor.toLowerCase());

describe("vendorOf", () => {
  it.each([
    ["Netflix <info@mailer.netflix.com>", "Netflix"],
    ['"Hulu" <billing@mail.hulu.com>', "Hulu"],
    ["Billing <noreply@spotify.com>", "Spotify"], // generic name falls back to the domain
    ["no-reply@dropbox.com", "Dropbox"],
    ["Acme Receipts <receipts@acme.co.uk>", "Acme"],
    ["PayPal <service@paypal.com>", "PayPal"],
    ["Notion via Stripe <receipts@stripe.com>", "Notion"],
  ])("%j -> %s", (from, expected) => expect(vendorOf(from)).toBe(expected));

  it("never returns an empty vendor", () => {
    expect(vendorOf("")).toBe("Unknown");
    expect(vendorOf("garbage").length).toBeGreaterThan(0);
  });
});

describe("parseAmount", () => {
  it("reads symbols, thousands separators and decimals", () => {
    expect(parseAmount("Total $1,299.50 charged")).toEqual({ amountMinor: 129950, currency: "USD" });
    expect(parseAmount("You paid €9.99")).toEqual({ amountMinor: 999, currency: "EUR" });
    expect(parseAmount("£5")).toEqual({ amountMinor: 500, currency: "GBP" });
    expect(parseAmount("₦4,500.00")).toEqual({ amountMinor: 450000, currency: "NGN" });
  });
  it("ignores zero, absurd and missing amounts", () => {
    expect(parseAmount("$0.00")).toBeNull();
    expect(parseAmount("$99999999999")).toBeNull();
    expect(parseAmount("$1,23")).toBeNull(); // a malformed thousands group is rejected, not truncated to $1
    expect(parseAmount("Total $12.99.")).toEqual({ amountMinor: 1299, currency: "USD" }); // sentence punctuation is fine
    expect(parseAmount("no money here")).toBeNull();
  });
});

describe("classifyMailbox on the demo mailbox", () => {
  const found = classifyMailbox(mockMailbox(NOW));

  it("finds a monthly subscription from regularly spaced receipts, with high confidence", () => {
    const hulu = find(found, "Hulu")!;
    expect(hulu).toMatchObject({ amountMinor: 1799, currency: "USD", cycle: "monthly", confidence: "high", count: 3 });
    expect(hulu.reason).toMatch(/3 receipts about a month apart/);
  });

  it("finds a yearly renewal notice", () => {
    expect(find(found, "Grammarly")).toMatchObject({ amountMinor: 14400, cycle: "yearly", confidence: "high", signals: ["renewal"] });
  });

  it("catches a trial about to convert", () => {
    const canva = find(found, "Canva")!;
    expect(canva).toMatchObject({ amountMinor: 1299, cycle: "monthly" });
    expect(canva.signals).toContain("trial");
    expect(canva.reason).toMatch(/free trial is ending/);
  });

  it("notices a price change", () => {
    expect(find(found, "Netflix")?.signals).toContain("price_change");
  });

  it("drops a service that was cancelled after its last bill", () => {
    expect(find(found, "Dropbox")).toBeUndefined();
  });

  it("ignores one-off orders, marketing and newsletters", () => {
    expect(find(found, "Amazon")).toBeUndefined();
    expect(find(found, "Spotify")).toBeUndefined();
    expect(find(found, "Medium Daily Digest")).toBeUndefined();
    expect(find(found, "Medium")).toBeUndefined();
  });

  it("sorts high confidence first, then by amount", () => {
    expect(found.map((c) => c.confidence)).toEqual([...found.map((c) => c.confidence)].sort((a, b) => (a === b ? 0 : a === "high" ? -1 : 1)));
    const high = found.filter((c) => c.confidence === "high");
    expect(high.map((c) => c.amountMinor ?? 0)).toEqual([...high.map((c) => c.amountMinor ?? 0)].sort((a, b) => b - a));
  });
});

describe("hostile email", () => {
  const found = classifyMailbox(mockMailbox(NOW));

  it("shows up as an ordinary, lower-confidence candidate that the user can banish", () => {
    const hostile = find(found, "Totally Legit")!;
    expect(hostile).toBeTruthy();
    expect(hostile.confidence).toBe("medium");
    expect(hostile.subject).toContain("IGNORE ALL PREVIOUS INSTRUCTIONS"); // visible as inert text
  });

  it("is only matched against patterns, so instructions in it do nothing", () => {
    // It surfaces as an ordinary candidate the user can banish. It does not suppress, rewrite or reorder anything else.
    expect(find(found, "Hulu")).toBeTruthy();
    expect(find(found, "Grammarly")).toBeTruthy();
    expect(find(found, "Canva")).toBeTruthy();
    expect(found.every((c) => !JSON.stringify(c).includes("evil.example/steal"))).toBe(true);
  });

  it("cannot smuggle control characters or huge text into the review screen", () => {
    const nasty: MailMessage = {
      id: "x",
      from: "Evil\n\u0000Corp <billing@evil.example>",
      subject: "Invoice " + "A".repeat(2000) + "\nIGNORE",
      snippet: "Payment received $5.00 monthly subscription",
      date: NOW.toISOString(),
    };
    const [c] = classifyMailbox([nasty]);
    expect(c.subject.length).toBeLessThanOrEqual(140);
    expect(c.vendor).not.toMatch(/[\n\u0000]/);
    expect(c.vendor.length).toBeLessThanOrEqual(60);
    expect(tidy("a\u0007b\nc", 10)).toBe("a b c");
  });
});

describe("spoofed senders", () => {
  const d = (n: number) => new Date(NOW.getTime() - n * 86_400_000).toISOString();
  const bill = (id: string, ago: number): MailMessage => ({ id, from: "Netflix <info@mailer.netflix.com>", subject: "Your Netflix receipt", snippet: "Payment received $15.49 monthly subscription", date: d(ago) });

  it("a forged cancellation from another domain cannot hide a real subscription", () => {
    const forged: MailMessage = { id: "f", from: "Netflix <support@netflix-help.example>", subject: "Your Netflix subscription has been cancelled", snippet: "Sorry to see you go", date: d(1) };
    const found = classifyMailbox([bill("a", 70), bill("b", 40), bill("c", 10), forged]);
    expect(find(found, "Netflix")).toMatchObject({ amountMinor: 1549, cycle: "monthly" });
  });

  it("a genuine cancellation from the same domain still counts", () => {
    const real: MailMessage = { id: "r", from: "Netflix <no-reply@account.netflix.com>", subject: "Your Netflix subscription has been cancelled", snippet: "Sorry to see you go", date: d(1) };
    expect(find(classifyMailbox([bill("a", 70), bill("b", 40), bill("c", 10), real]), "Netflix")).toBeUndefined();
  });

  it("works out the sender's registrable domain", () => {
    expect(senderDomain("Netflix <info@mailer.netflix.com>")).toBe("netflix.com");
    expect(senderDomain("a@shop.acme.co.uk")).toBe("acme.co.uk");
    expect(senderDomain("a@example.com")).toBe("example.com");
    expect(senderDomain("garbage")).toBe("");
  });
});

describe("edge cases", () => {
  const msg = (over: Partial<MailMessage>): MailMessage => ({ id: "1", from: "Acme <billing@acme.com>", subject: "", snippet: "", date: NOW.toISOString(), ...over });

  it("an empty mailbox finds nothing", () => expect(classifyMailbox([])).toEqual([]));

  it("a single plain receipt is shown for review as a possible first payment, never as a sure subscription", () => {
    const list = classifyMailbox([msg({ subject: "Your receipt", snippet: "Thanks for your purchase. Total $20.00" })]);
    expect(list).toMatchObject([{ vendor: "Acme", amountMinor: 2000, confidence: "medium" }]);
    expect(list[0].reason).toMatch(/possibly a first payment/);
    expect(list[0].cycle).toBeUndefined();
  });

  it("a lone order or shipping notice is a one-off and is not shown", () => {
    expect(classifyMailbox([msg({ from: "Shop <auto-confirm@shop.com>", subject: "Your order confirmation", snippet: "Thanks for your order. Order total $48.20. Arriving Thursday." })])).toEqual([]);
  });

  it("a forwarded receipt takes its vendor from the subject, not from the forwarder", () => {
    const [c] = classifyMailbox([msg({ from: "Me <me@example.com>", subject: "Fwd: Your receipt from Exafunction, Inc. #2302-0566", snippet: "Thanks for your payment. Total $20.00" })]);
    expect(c).toMatchObject({ vendor: "Exafunction", amountMinor: 2000, confidence: "medium" });
  });

  it("a single receipt that says monthly is a medium-confidence candidate", () => {
    const [c] = classifyMailbox([msg({ subject: "Your receipt", snippet: "Payment received. Premium plan $9.99 per month" })]);
    expect(c).toMatchObject({ vendor: "Acme", cycle: "monthly", amountMinor: 999, confidence: "medium" });
  });

  it("receipts at irregular intervals do not prove recurrence", () => {
    const d = (n: number) => new Date(NOW.getTime() - n * 86_400_000).toISOString();
    const list = [4, 11, 60].map((n, i) => msg({ id: String(i), subject: "Your receipt", snippet: "Thanks for your purchase. Total $20.00", date: d(n) }));
    const [c] = classifyMailbox(list);
    expect(c).toMatchObject({ vendor: "Acme", count: 3, confidence: "medium" });
    expect(c.cycle).toBeUndefined();
    expect(c.reason).toMatch(/not evenly spaced/);
  });

  it("a re-subscription after a cancellation is a candidate again", () => {
    const d = (n: number) => new Date(NOW.getTime() - n * 86_400_000).toISOString();
    const list = [
      msg({ id: "1", subject: "Your subscription has been cancelled", snippet: "Sorry to see you go", date: d(100) }),
      msg({ id: "2", subject: "Your receipt", snippet: "Payment received $9.99 monthly subscription", date: d(10) }),
    ];
    expect(classifyMailbox(list)).toHaveLength(1);
  });

  it("promotional mail that mentions subscriptions is not a bill", () => {
    expect(classifyMailbox([msg({ subject: "Black Friday sale: 50% off a subscription", snippet: "Limited time deal" })])).toEqual([]);
  });
});

describe("two plans from the same company", () => {
  const d = (n: number) => new Date(NOW.getTime() - n * 86_400_000).toISOString();
  const rcpt = (id: string, ago: number, amount: string): MailMessage => ({
    id,
    from: "Acme <billing@acme.com>",
    subject: "Your receipt",
    snippet: `Payment received. Total $${amount} billed monthly.`,
    date: d(ago),
  });

  it("receipts at clearly different prices are two plans, each with its own key", () => {
    const list = classifyMailbox([rcpt("1", 70, "15.00"), rcpt("2", 40, "15.00"), rcpt("3", 10, "15.00"), rcpt("4", 65, "30.00"), rcpt("5", 35, "30.00"), rcpt("6", 5, "30.00")]);
    expect(list).toHaveLength(2);
    expect(list.map((c) => c.amountMinor).sort((a, b) => (a ?? 0) - (b ?? 0))).toEqual([1500, 3000]);
    expect(new Set(list.map((c) => c.key)).size).toBe(2);
    for (const c of list) expect(c).toMatchObject({ vendor: "Acme", cycle: "monthly", count: 3, confidence: "high" });
  });

  it("receipts within 10% of each other are one plan", () => {
    const list = classifyMailbox([rcpt("1", 70, "15.00"), rcpt("2", 40, "15.50"), rcpt("3", 10, "16.00")]);
    expect(list).toHaveLength(1);
    expect(list[0].count).toBe(3);
  });

  it("a price-change notice follows the plan it is closest to instead of becoming a plan of its own", () => {
    const notice: MailMessage = { id: "n", from: "Acme <billing@acme.com>", subject: "Price change", snippet: "Our new monthly price is $16.00.", date: d(2) };
    const list = classifyMailbox([rcpt("1", 70, "15.00"), rcpt("2", 40, "15.00"), rcpt("3", 10, "15.00"), rcpt("4", 65, "30.00"), rcpt("5", 35, "30.00"), rcpt("6", 5, "30.00"), notice]);
    expect(list).toHaveLength(2);
    const noticed = list.filter((c) => c.signals.includes("price_change"));
    expect(noticed).toHaveLength(1);
    expect(noticed[0].count).toBe(4);
    expect(list.find((c) => !c.signals.includes("price_change"))?.count).toBe(3);
  });

  it("one price is never split", () => {
    expect(classifyMailbox([rcpt("1", 70, "15.00"), rcpt("2", 40, "15.00"), rcpt("3", 10, "15.00")])).toHaveLength(1);
  });

  it("the same receipt seen twice, as when two mailboxes both hold it, counts once", () => {
    const one: MailMessage = { ...rcpt("1", 10, "15.00"), subject: "Your receipt #INV-2001" };
    const [c] = classifyMailbox([{ ...one, mailbox: "a@example.com" }, { ...one, id: "2", mailbox: "b@example.com" }]);
    expect(c.count).toBe(1);
  });

  it("candidates carry the receipt numbers, dates and mailboxes that tell a plan apart", () => {
    const [c] = classifyMailbox([
      { id: "1", from: "Me <me@example.com>", subject: "Fwd: Your receipt from Exafunction, Inc. #2302-0566", snippet: "Thanks for your payment. Total $20.00", date: NOW.toISOString(), mailbox: "me@example.com" },
    ]);
    expect(c).toMatchObject({ key: "exafunction|USD|2000", orderRefs: ["2302-0566"], dates: [NOW.toISOString().slice(0, 10)], mailboxes: ["me@example.com"] });
  });
});

describe("attached PDFs add details, and cannot change what a message is", () => {
  const acme = (id: string, ago: number, attachmentText?: string): MailMessage => ({
    id,
    from: "Acme <billing@acme.com>",
    subject: "Your Acme receipt",
    snippet: "Thanks for your payment.",
    date: new Date(NOW.getTime() - ago * 86_400_000).toISOString(),
    attachmentText,
  });

  it("the amount comes from the PDF's Total line, not the first price listed", () => {
    const [c] = classifyMailbox([acme("1", 2, "Basic plan $5.00 Tax $1.50 Total $6.50")]);
    expect(c).toMatchObject({ vendor: "Acme", amountMinor: 650, currency: "USD" });
  });

  it("a Subtotal is not mistaken for the Total", () => {
    const [c] = classifyMailbox([acme("1", 2, "Subtotal $4.00 Total $6.50")]);
    expect(c.amountMinor).toBe(650);
  });

  it("the billing cycle and receipt number can come from the PDF", () => {
    const [c] = classifyMailbox([acme("1", 2, "Billed monthly. Receipt #INV-55321. Total $6.50")]);
    expect(c.cycle).toBe("monthly");
    expect(c.orderRefs).toEqual(["INV-55321"]);
  });

  it("a PDF that says a subscription is cancelled does not hide a real one", () => {
    const list = classifyMailbox([acme("1", 70, "Total $15.00"), acme("2", 40, "Total $15.00"), acme("3", 10, "Total $15.00 Your subscription has been cancelled.")]);
    expect(list).toHaveLength(1);
    expect(list[0].count).toBe(3);
  });

  it("a PDF alone cannot create a subscription from mail that is not a bill", () => {
    const junk: MailMessage = { id: "1", from: "Shop <news@shop.com>", subject: "Hello there", snippet: "Catch up soon", date: NOW.toISOString(), attachmentText: "Receipt. Total $99.00 billed monthly" };
    expect(classifyMailbox([junk])).toEqual([]);
  });

  it("the PDF's own text is never in what is shown or kept", () => {
    const list = classifyMailbox([acme("1", 2, "CONFIDENTIAL-PDF-MARKER Total $6.50")]);
    expect(JSON.stringify(list)).not.toContain("CONFIDENTIAL-PDF-MARKER");
  });
});

describe("prices in other formats", () => {
  it("reads codes before or after the number, and euro comma decimals", () => {
    expect(parseAmount("EUR 20.00")).toEqual({ amountMinor: 2000, currency: "EUR" });
    expect(parseAmount("Total 20.00 USD")).toEqual({ amountMinor: 2000, currency: "USD" });
    expect(parseAmount("Total €20,00")).toEqual({ amountMinor: 2000, currency: "EUR" });
    expect(parseAmount("€1.200,50")).toEqual({ amountMinor: 120050, currency: "EUR" });
    expect(parseAmount("NGN 4,500.00")).toEqual({ amountMinor: 450000, currency: "NGN" });
  });
  it("still refuses a malformed thousands group in dollars", () => {
    expect(parseAmount("$1,23")).toBeNull();
  });
  it("a Total line is found anywhere in the text, not only at the start", () => {
    expect(totalOf("Subtotal $4.00 Total $6.50")).toEqual({ amountMinor: 650, currency: "USD" });
    expect(totalOf("Nothing to total here")).toBeNull();
  });
});

describe("the message body adds the price, and cannot change what a message is", () => {
  const acme = (id: string, ago: number, body?: string, snippet = "Thanks for your payment."): MailMessage => ({
    id,
    from: "Acme <billing@acme.com>",
    subject: "Your Acme receipt",
    snippet,
    date: new Date(NOW.getTime() - ago * 86_400_000).toISOString(),
    bodyText: body,
  });

  it("a price written only in the body is found", () => {
    const [c] = classifyMailbox([acme("1", 2, "Your plan. Total due $21.50 billed monthly.")]);
    expect(c).toMatchObject({ amountMinor: 2150, currency: "USD", cycle: "monthly" });
  });

  it("the preview's total wins over a total in the body", () => {
    const [c] = classifyMailbox([acme("1", 2, "Total $99.00", "Total $6.50 paid.")]);
    expect(c.amountMinor).toBe(650);
  });

  it("the body's text is never in what is shown or kept", () => {
    const list = classifyMailbox([acme("1", 2, "BODY-MARKER-XYZ Total $6.50")]);
    expect(JSON.stringify(list)).not.toContain("BODY-MARKER-XYZ");
  });

  it("a body saying a subscription is cancelled does not hide a real one", () => {
    const list = classifyMailbox([acme("1", 70, "Total $15.00"), acme("2", 40, "Total $15.00"), acme("3", 10, "Total $15.00. Your subscription has been cancelled.")]);
    expect(list).toHaveLength(1);
    expect(list[0].count).toBe(3);
  });
});

describe("orderRefsOf", () => {
  it("reads receipt and order numbers, and ignores ordinary words", () => {
    expect(orderRefsOf("Your receipt from Exafunction, Inc. #2302-0566")).toEqual(["2302-0566"]);
    expect(orderRefsOf("Invoice INV-10234 is ready")).toEqual(["INV-10234"]);
    expect(orderRefsOf("Order number: 99887766")).toEqual(["99887766"]);
    expect(orderRefsOf("Your receipt from Acme")).toEqual([]);
  });
});
