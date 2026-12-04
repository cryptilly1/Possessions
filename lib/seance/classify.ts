import type { BillingCycle } from "@/lib/domain/types";
import { cycleOf } from "@/lib/evidence/csv";

/**
 * The Séance: find subscriptions in a mailbox.
 *
 * Deliberately rule-based. Email content is private and untrusted, so it never goes to a language model and
 * cannot instruct anything: it is only ever matched against patterns, and what comes out is a small set of
 * validated fields. A hostile email can at worst produce a candidate the user is free to banish.
 */

export interface MailMessage {
  id: string;
  /** "Netflix <info@mailer.netflix.com>" */
  from: string;
  subject: string;
  /** The short preview Gmail provides. Full bodies are never fetched. */
  snippet: string;
  /** ISO date. */
  date: string;
  /** Which connected mailbox this came from, when more than one is connected. */
  mailbox?: string;
  /**
   * The text of a PDF attached to the message, when there is one. Read on our server, used for amounts, cycles and
   * receipt numbers only, and never stored or shown. It cannot set a signal or a cancellation, so a PDF cannot
   * hide a subscription or invent one on its own.
   */
  attachmentText?: string;
  /**
   * The text of the message body, read in memory for the price and cycle. Same rules as attachmentText: it is never
   * stored or shown, and it cannot set a signal, a cancellation or a vendor name.
   */
  bodyText?: string;
}

export type Signal = "receipt" | "renewal" | "trial" | "price_change";

export interface SeanceCandidate {
  /** One plan from one company: vendor and price. Two plans from the same company have two keys. */
  key: string;
  vendor: string;
  amountMinor?: number;
  currency?: string;
  cycle?: BillingCycle;
  signals: Signal[];
  /** How many messages support this. */
  count: number;
  lastSeen: string;
  /** Subject of the most recent supporting message, trimmed. Shown on screen, never saved. */
  subject: string;
  confidence: "high" | "medium";
  /** Plain-language why, for the review screen. */
  reason: string;
  /** Receipt or order numbers seen in the supporting mail. Used to tell a receipt already on file from a new plan. */
  orderRefs: string[];
  /** YYYY-MM-DD of the supporting messages. */
  dates: string[];
  /** Which connected mailboxes hold the supporting mail. */
  mailboxes: string[];
}

const RECEIPT = /\b(receipt|invoice|payment (?:received|confirmation|successful|processed)|thanks? for your (?:payment|purchase|order)|you paid|order confirmation|billing statement|your .{0,20}bill)\b/i;
const RENEWAL = /\b(renew(?:s|al|ing|ed)?|will be charged|upcoming (?:charge|payment)|auto-?renew|next billing|your subscription (?:is|will|has))\b/i;
const TRIAL = /\b(?:trial (?:is )?(?:ending|ends|expires|expiring)|free trial|trial period)\b/i;
const PRICE = /\b(?:price (?:change|increase)|prices? (?:are )?(?:going up|changing)|new (?:monthly |annual )?price|rate (?:change|increase))\b/i;
const CANCELLED = /\b(?:cancel(?:l)?ed|cancellation (?:confirm\w*|complete\w*)|subscription (?:has )?ended|sorry to see you go|membership (?:has )?ended)\b/i;
const PROMO = /\b(?:\d+% off|sale|deal|save up to|limited time|newsletter|webinar|new arrivals|unsubscribe from|special offer|black friday)\b/i;
const RECURRING_HINT = /\b(?:subscription|membership|monthly|per month|\/mo\b|annual|yearly|per year|\/yr\b|plan|premium|plus|pro\b)\b/i;
const MONTHLY = /\b(?:monthly|per month|\/mo\b|every month|each month)\b/i;
const YEARLY = /\b(?:annual|annually|yearly|per year|\/yr\b|every year|each year)\b/i;

const GENERIC_NAMES = /^(?:billing|receipts?|invoices?|payments?|accounts?|support|team|no-?reply|noreply|info|hello|help|service|notifications?|orders?|mail|mailer|customer ?(?:service|care)|the)$/i;

const SYMBOL_CURRENCY: Record<string, string> = { $: "USD", "€": "EUR", "£": "GBP", "₦": "NGN", "₹": "INR", "US$": "USD" };

/** Strip control characters and cap length. Everything shown from an email goes through this. */
export const tidy = (s: string, max: number) => s.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

function titleCase(s: string) {
  return s.replace(/[-_.]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()).trim();
}

/** "Netflix <info@mailer.netflix.com>" -> "Netflix". Falls back to the domain when the name is generic. */
export function vendorOf(from: string): string {
  const m = from.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  const display = tidy(m ? m[1] : "", 60).replace(/\s+(?:via|from)\s+.+$/i, "").replace(/\b(?:billing|receipts?|team|support|payments?|noreply|no-reply)\b/gi, "").trim();
  const address = (m ? m[2] : from).trim().toLowerCase();
  if (display && !GENERIC_NAMES.test(display) && display.length >= 2) return titleCase(display);
  const domain = address.split("@")[1] ?? "";
  const parts = domain.split(".").filter(Boolean);
  // second-level domain, tolerating co.uk style suffixes
  const sld = parts.length >= 3 && parts[parts.length - 2].length <= 3 ? parts[parts.length - 3] : (parts[parts.length - 2] ?? parts[0] ?? "");
  return sld ? titleCase(sld) : "Unknown";
}

/**
 * A number as written in an email, normalised to minor units. Thousands and decimal separators differ by country:
 * "1,299.50" and "1.299,50" are both read correctly. A comma is a decimal only for euros ("€20,00"), so "$1,23"
 * stays malformed and is rejected rather than read as $1.23.
 */
function minorOf(token: string, currency: string): number | null {
  const lastComma = token.lastIndexOf(",");
  const lastDot = token.lastIndexOf(".");
  let s: string | null = token;
  if (lastComma >= 0 && lastDot >= 0) {
    s = lastComma > lastDot ? token.replace(/\./g, "").replace(",", ".") : token.replace(/,/g, "");
  } else if (lastComma >= 0) {
    const frac = token.length - lastComma - 1;
    if (frac === 3 && /^\d{1,3}(,\d{3})+$/.test(token)) s = token.replace(/,/g, "");
    else if (currency === "EUR" && token.indexOf(",") === lastComma && frac >= 1 && frac <= 2) s = token.replace(",", ".");
    else s = null;
  } else if (lastDot >= 0) {
    const frac = token.length - lastDot - 1;
    if (frac === 3 && /^\d{1,3}(\.\d{3})+$/.test(token)) s = token.replace(/\./g, "");
    else if (frac >= 1 && frac <= 2 && token.indexOf(".") === lastDot) s = token;
    else s = null;
  }
  if (s === null) return null;
  const minor = Math.round(Number(s) * 100);
  if (!Number.isFinite(minor) || minor <= 0 || minor > 1_000_000_00) return null;
  return minor;
}

const NUMBER = "\\d(?:[\\d.,]*\\d)?";
const CODES = "USD|EUR|GBP|NGN|INR";
/** Each pattern says how to read its own match: which part is the number and which is the currency. */
const AMOUNT_PATTERNS: { re: RegExp; read: (m: RegExpMatchArray) => { token: string; currency: string } }[] = [
  // "$20.00", "US$20.00", "€20,00": the symbol first
  {
    re: new RegExp(`(US\\$|\\$|€|£|₦|₹)\\s?(${NUMBER})(?!\\d)(?![,.]\\d)`),
    read: (m) => ({ currency: SYMBOL_CURRENCY[m[1]] ?? "USD", token: m[2] }),
  },
  // "USD 20.00", "EUR 20,00": the code first
  {
    re: new RegExp(`(?<![A-Za-z])(${CODES})\\s?(${NUMBER})(?!\\d)(?![,.]\\d)`, "i"),
    read: (m) => ({ currency: m[1].toUpperCase(), token: m[2] }),
  },
  // "20.00 USD": the code after
  {
    re: new RegExp(`(?<![\\d.,])(${NUMBER})\\s?(${CODES})(?![A-Za-z])`, "i"),
    read: (m) => ({ currency: m[2].toUpperCase(), token: m[1] }),
  },
];

/** Reads the first valid amount in the text. A number must not stop inside a longer one: "$99999999999" is rejected, not read as "$999". */
export function parseAmount(text: string): { amountMinor: number; currency: string } | null {
  let best: { index: number; amountMinor: number; currency: string } | null = null;
  for (const { re, read } of AMOUNT_PATTERNS) {
    const m = text.match(re);
    if (!m || m.index === undefined) continue;
    const { token, currency } = read(m);
    const amountMinor = minorOf(token, currency);
    if (amountMinor !== null && (!best || m.index < best.index)) best = { index: m.index, amountMinor, currency };
  }
  return best ? { amountMinor: best.amountMinor, currency: best.currency } : null;
}

/** The amount on a "Total" line, wherever it appears. Receipts list items first, so the first price is often not the total. */
export function totalOf(text: string): { amountMinor: number; currency: string } | null {
  for (const m of text.matchAll(/\btotal\b/gi)) {
    const amount = parseAmount(text.slice(m.index ?? 0, (m.index ?? 0) + 40));
    if (amount) return amount;
  }
  return null;
}

const cycleFromText = (t: string): BillingCycle | undefined => (YEARLY.test(t) ? "yearly" : MONTHLY.test(t) ? "monthly" : undefined);

const ORDER_REF = /(?:#\s?|\b(?:order|invoice|receipt|confirmation|reference|ref)\s*(?:no\.?|number|id|#)?\s*[:#]?\s*)([A-Z0-9][A-Z0-9-]{4,24})/gi;

/** Receipt or order numbers in a message: "#2302-0566", "Invoice INV-10234". A number needs a digit, so ordinary words never count. */
export function orderRefsOf(text: string): string[] {
  const out = new Set<string>();
  for (const m of text.matchAll(ORDER_REF)) if (/\d/.test(m[1])) out.add(m[1]);
  return [...out];
}

/** Compare receipt numbers without caring about case, dashes or spaces. */
export const normRef = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");

interface Tagged {
  m: MailMessage;
  vendor: string;
  /** Registrable domain of the sender, e.g. "netflix.com". Display names are free text and can be forged. */
  domain: string;
  signals: Signal[];
  cancelled: boolean;
  /** A lone order, shipping or booking notice. Never a subscription. */
  oneOff: boolean;
}

/** Order, shipping and booking notices. A single one of these is a one-off purchase. */
const ONE_OFF = /\b(?:order (?:confirmation|placed|shipped|delivered|#)|your order|has shipped|shipped|arriving|delivered|tracking|parcel|reservation|booking|itinerary|hotel)\b/i;
const FORWARD_PREFIX = /^\s*(?:(?:fwd?|fw)\s*:\s*)+/i;
const VENDOR_IN_SUBJECT = /\bfrom\s+(.+?)(?=\s*(?:#|\(|\bfor\b|\bon\b|\btotal\b|\bamount\b|$))/i;

/** A forwarded receipt comes from the user's own address, so the vendor is named in the subject: "Fwd: Your receipt from Exafunction, Inc. #123" -> "Exafunction". */
function forwardedVendor(subject: string): string | null {
  if (!FORWARD_PREFIX.test(subject)) return null;
  const m = subject.replace(FORWARD_PREFIX, "").match(VENDOR_IN_SUBJECT);
  if (!m) return null;
  const name = tidy(m[1], 60).replace(/,?\s*(?:inc|llc|ltd|limited|corp|co)\.?$/i, "").replace(/[,.]+$/, "").trim();
  return name.length >= 2 ? name : null;
}

/** "Netflix <info@mailer.netflix.com>" -> "netflix.com". Handles two-part suffixes like co.uk. */
export function senderDomain(from: string): string {
  const m = from.match(/<([^>]+)>/);
  const address = (m ? m[1] : from).trim().toLowerCase();
  const host = address.split("@")[1] ?? "";
  const parts = host.split(".").filter(Boolean);
  if (parts.length <= 2) return parts.join(".");
  const twoPartSuffix = parts[parts.length - 2].length <= 3 && parts[parts.length - 1].length <= 3;
  return parts.slice(twoPartSuffix ? -3 : -2).join(".");
}

function tag(m: MailMessage): Tagged | null {
  const text = `${m.subject} ${m.snippet}`;
  const signals: Signal[] = [];
  if (RECEIPT.test(text)) signals.push("receipt");
  if (RENEWAL.test(text)) signals.push("renewal");
  if (TRIAL.test(text)) signals.push("trial");
  if (PRICE.test(text)) signals.push("price_change");
  const cancelled = CANCELLED.test(text);
  if (signals.length === 0 && !cancelled) return null;
  // Marketing is not a bill. A promotion that merely mentions "subscription" does not count.
  if (PROMO.test(m.subject) && !signals.includes("receipt") && !signals.includes("renewal")) return null;
  const oneOff = signals.length === 1 && signals[0] === "receipt" && ONE_OFF.test(text);
  return { m, vendor: forwardedVendor(m.subject) ?? vendorOf(m.from), domain: senderDomain(m.from), signals, cancelled, oneOff };
}

/** Everything a message says about its money, cycle and numbers: subject, preview, body and any attached PDF. */
const textOf = (t: Tagged) => `${t.m.subject} ${t.m.snippet} ${t.m.attachmentText ?? ""} ${t.m.bodyText ?? ""}`;

/**
 * The message's amount. A receipt's total in its PDF is the most reliable; then a total in the subject or preview;
 * then a total in the body text, which is only read when nothing better is there.
 */
const amountOf = (t: Tagged) => {
  const own = `${t.m.subject} ${t.m.snippet}`;
  return (t.m.attachmentText && totalOf(t.m.attachmentText)) || totalOf(own) || parseAmount(own) || (t.m.bodyText && totalOf(t.m.bodyText)) || null;
};
type Amount = NonNullable<ReturnType<typeof parseAmount>>;

/**
 * Two plans from one company (a personal plan and a family plan, say) have receipts at clearly different prices.
 * Receipts within 10% of each other are one plan. Other notices follow the plan whose price is closest, and
 * anything without a price goes to the biggest plan. With one price, nothing is split.
 */
function splitPlans(group: Tagged[]): Tagged[][] {
  const priced = group
    .filter((t) => t.signals.includes("receipt") && !t.oneOff)
    .map((t) => ({ t, a: amountOf(t) }))
    .filter((x): x is { t: Tagged; a: Amount } => !!x.a)
    .sort((x, y) => x.a.amountMinor - y.a.amountMinor);
  const clusters: { ref: Amount; items: Tagged[] }[] = [];
  for (const { t, a } of priced) {
    const c = clusters.find((k) => k.ref.currency === a.currency && a.amountMinor <= k.ref.amountMinor * 1.1);
    if (c) c.items.push(t);
    else clusters.push({ ref: a, items: [t] });
  }
  if (clusters.length < 2) return [group];

  const plans = clusters.map((c) => [...c.items]);
  const placed = new Set(clusters.flatMap((c) => c.items));
  const biggest = plans.reduce((best, p, i) => (p.length > plans[best].length ? i : best), 0);
  for (const t of group) {
    if (placed.has(t)) continue;
    const a = amountOf(t);
    let idx = biggest;
    if (a) {
      let bestDiff = Infinity;
      clusters.forEach((c, i) => {
        if (c.ref.currency !== a.currency) return;
        const d = Math.abs(c.ref.amountMinor - a.amountMinor);
        if (d < bestDiff) {
          bestDiff = d;
          idx = i;
        }
      });
    }
    plans[idx].push(t);
  }
  return plans.map((p) => p.sort((x, y) => x.m.date.localeCompare(y.m.date)));
}

/** One candidate from the messages of one plan, or null when they are not billing at all. */
function candidateFor(plan: Tagged[]): SeanceCandidate | null {
  const latest = plan[plan.length - 1];
  const billing = plan.filter((t) => !t.oneOff && t.signals.some((s) => s === "receipt" || s === "renewal" || s === "trial" || s === "price_change"));
  if (billing.length === 0) return null;
  const signals = [...new Set(billing.flatMap((t) => t.signals))] as Signal[];

  const receipts = billing.filter((t) => t.signals.includes("receipt"));
  const amounts = receipts.map(amountOf).filter((a): a is Amount => !!a);
  const newest = [...billing].reverse().map((t) => ({ t, a: amountOf(t) })).find((x) => x.a);
  const amount = newest?.a ?? undefined;

  // Regular spacing across receipts proves recurrence better than any keyword.
  const gaps = receipts.slice(1).map((t, i) => (new Date(t.m.date).getTime() - new Date(receipts[i].m.date).getTime()) / 86_400_000);
  const gapCycle = gaps.map(cycleOf).filter(Boolean);
  const regular = receipts.length >= 2 && gapCycle.length >= Math.ceil(gaps.length * 0.6);
  const hintText = billing.map(textOf).join(" ");
  const cycle: BillingCycle | undefined = regular ? (gapCycle[gapCycle.length - 1] as BillingCycle) : cycleFromText(hintText);
  const similar = amounts.length >= 2 && Math.max(...amounts.map((a) => a.amountMinor)) <= Math.min(...amounts.map((a) => a.amountMinor)) * 1.25;

  // A lone receipt may be a first payment. It is never saved on its own: every candidate goes to review.
  const confidence = (regular && similar) || (signals.includes("renewal") && !!amount && !!cycle) ? "high" : "medium";
  const reason = regular
    ? `${receipts.length} receipts about ${cycle === "yearly" ? "a year" : cycle === "weekly" ? "a week" : "a month"} apart${amount ? `, latest ${(amount.amountMinor / 100).toFixed(2)} ${amount.currency}` : ""}`
    : signals.includes("trial")
      ? "A free trial is ending, so a charge is coming"
      : signals.includes("price_change")
        ? "They announced a price change"
        : signals.includes("renewal")
          ? `A renewal notice${amount ? ` for ${(amount.amountMinor / 100).toFixed(2)} ${amount.currency}` : ""}`
          : cycle && RECURRING_HINT.test(hintText)
            ? "A receipt that mentions a subscription"
            : receipts.length > 1
              ? "Several receipts that are not evenly spaced. Check whether this is a subscription"
              : "A single receipt, possibly a first payment. Check whether this is a subscription";

  const vendor = tidy(latest.vendor, 60);
  return {
    key: [vendor.toLowerCase(), amount?.currency ?? "", amount?.amountMinor ?? ""].join("|"),
    vendor,
    amountMinor: amount?.amountMinor,
    currency: amount?.currency,
    cycle,
    signals,
    count: billing.length,
    lastSeen: latest.m.date,
    subject: tidy(latest.m.subject, 140),
    confidence,
    reason,
    orderRefs: [...new Set(billing.flatMap((t) => orderRefsOf(textOf(t))).map((r) => tidy(r, 40)))].slice(0, 12),
    dates: [...new Set(billing.map((t) => t.m.date.slice(0, 10)))].slice(0, 12),
    mailboxes: [...new Set(billing.map((t) => t.m.mailbox).filter((x): x is string => !!x))].slice(0, 3),
  };
}

export function classifyMailbox(messages: MailMessage[]): SeanceCandidate[] {
  const byVendor = new Map<string, Tagged[]>();
  const seen = new Set<string>();
  for (const msg of messages) {
    const t = tag(msg);
    if (!t || t.vendor === "Unknown") continue;
    // The same receipt can sit in two mailboxes, or be forwarded. It counts once.
    const same = [t.vendor.toLowerCase(), t.m.date.slice(0, 10), amountOf(t)?.amountMinor ?? "", orderRefsOf(textOf(t)).join(","), t.signals.join(",")].join("|");
    if (seen.has(same)) continue;
    seen.add(same);
    byVendor.set(t.vendor.toLowerCase(), [...(byVendor.get(t.vendor.toLowerCase()) ?? []), t]);
  }

  const out: SeanceCandidate[] = [];
  for (const group of byVendor.values()) {
    const sorted = [...group].sort((a, b) => a.m.date.localeCompare(b.m.date));

    // A cancellation after the last bill means it is already defeated. Do not haunt the user about it.
    // But a display name is free text: anyone can write "Netflix" on an email. So a cancellation only counts when
    // it comes from the same domain as that vendor's bills. Otherwise a forged "your subscription is cancelled"
    // could hide a real subscription.
    const lastBill = [...sorted].reverse().find((t) => !t.oneOff && (t.signals.includes("receipt") || t.signals.includes("renewal")));
    const lastCancel = [...sorted].reverse().find((t) => t.cancelled && (!lastBill || t.domain === lastBill.domain));
    if (lastCancel && (!lastBill || lastCancel.m.date >= lastBill.m.date)) continue;

    for (const plan of splitPlans(sorted)) {
      const c = candidateFor(plan);
      if (c) out.push(c);
    }
  }

  // Keys must be unique so the review screen can tell plans apart.
  const used = new Map<string, number>();
  for (const c of out) {
    const n = (used.get(c.key) ?? 0) + 1;
    used.set(c.key, n);
    if (n > 1) c.key = `${c.key}|${n}`;
  }
  return out.sort((a, b) => (a.confidence === b.confidence ? (b.amountMinor ?? 0) - (a.amountMinor ?? 0) : a.confidence === "high" ? -1 : 1));
}
