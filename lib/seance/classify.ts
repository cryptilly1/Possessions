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
}

export type Signal = "receipt" | "renewal" | "trial" | "price_change";

export interface SeanceCandidate {
  vendor: string;
  amountMinor?: number;
  currency?: string;
  cycle?: BillingCycle;
  signals: Signal[];
  /** How many messages support this. */
  count: number;
  lastSeen: string;
  /** Subject of the most recent supporting message, trimmed. */
  subject: string;
  confidence: "high" | "medium";
  /** Plain-language why, for the review screen. */
  reason: string;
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

export function parseAmount(text: string): { amountMinor: number; currency: string } | null {
  // The lookahead refuses to stop in the middle of a longer number, so "$99999999999" is rejected
  // rather than read as "$999".
  const re = /(US\$|\$|€|£|₦|₹)\s?(\d{1,3}(?:,\d{3})*(?:\.\d{1,2})?|\d+(?:\.\d{1,2})?)(?![\d,])/;
  const m = text.match(re);
  if (!m) return null;
  const n = Number(m[2].replace(/,/g, ""));
  const minor = Math.round(n * 100);
  if (!Number.isFinite(minor) || minor <= 0 || minor > 1_000_000_00) return null;
  return { amountMinor: minor, currency: SYMBOL_CURRENCY[m[1]] ?? "USD" };
}

const cycleFromText = (t: string): BillingCycle | undefined => (YEARLY.test(t) ? "yearly" : MONTHLY.test(t) ? "monthly" : undefined);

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

export function classifyMailbox(messages: MailMessage[]): SeanceCandidate[] {
  const byVendor = new Map<string, Tagged[]>();
  for (const msg of messages) {
    const t = tag(msg);
    if (!t || t.vendor === "Unknown") continue;
    byVendor.set(t.vendor.toLowerCase(), [...(byVendor.get(t.vendor.toLowerCase()) ?? []), t]);
  }

  const out: SeanceCandidate[] = [];
  for (const group of byVendor.values()) {
    const sorted = [...group].sort((a, b) => a.m.date.localeCompare(b.m.date));
    const latest = sorted[sorted.length - 1];

    // A cancellation after the last bill means it is already defeated. Do not haunt the user about it.
    // But a display name is free text: anyone can write "Netflix" on an email. So a cancellation only counts when
    // it comes from the same domain as that vendor's bills. Otherwise a forged "your subscription is cancelled"
    // could hide a real subscription.
    const lastBill = [...sorted].reverse().find((t) => !t.oneOff && (t.signals.includes("receipt") || t.signals.includes("renewal")));
    const lastCancel = [...sorted].reverse().find((t) => t.cancelled && (!lastBill || t.domain === lastBill.domain));
    if (lastCancel && (!lastBill || lastCancel.m.date >= lastBill.m.date)) continue;

    const billing = sorted.filter((t) => !t.oneOff && t.signals.some((s) => s === "receipt" || s === "renewal" || s === "trial" || s === "price_change"));
    if (billing.length === 0) continue;
    const signals = [...new Set(billing.flatMap((t) => t.signals))] as Signal[];

    const receipts = billing.filter((t) => t.signals.includes("receipt"));
    const amounts = receipts.map((t) => parseAmount(`${t.m.snippet} ${t.m.subject}`)).filter((a): a is NonNullable<typeof a> => !!a);
    const newest = [...billing].reverse().map((t) => ({ t, a: parseAmount(`${t.m.snippet} ${t.m.subject}`) })).find((x) => x.a);
    const amount = newest?.a ?? undefined;

    // Regular spacing across receipts proves recurrence better than any keyword.
    const gaps = receipts.slice(1).map((t, i) => (new Date(t.m.date).getTime() - new Date(receipts[i].m.date).getTime()) / 86_400_000);
    const gapCycle = gaps.map(cycleOf).filter(Boolean);
    const regular = receipts.length >= 2 && gapCycle.length >= Math.ceil(gaps.length * 0.6);
    const hintText = billing.map((t) => `${t.m.subject} ${t.m.snippet}`).join(" ");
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

    out.push({
      vendor: tidy(latest.vendor, 60),
      amountMinor: amount?.amountMinor,
      currency: amount?.currency,
      cycle,
      signals,
      count: billing.length,
      lastSeen: latest.m.date,
      subject: tidy(latest.m.subject, 140),
      confidence,
      reason,
    });
  }
  return out.sort((a, b) => (a.confidence === b.confidence ? (b.amountMinor ?? 0) - (a.amountMinor ?? 0) : a.confidence === "high" ? -1 : 1));
}
