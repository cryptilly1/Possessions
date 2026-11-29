import type { BillingCycle } from "@/lib/domain/types";

/**
 * Bank or card statement CSV in, recurring-charge candidates out. Runs entirely in the browser:
 * a statement never leaves the user's machine. Candidates become Haunts for the user to judge.
 */

export interface Charge {
  date: Date;
  description: string;
  amountMinor: number;
}

export interface RecurringCandidate {
  vendor: string;
  amountMinor: number;
  cycle: BillingCycle;
  occurrences: number;
  lastSeen: string;
  /** Raw description of the latest charge, kept for the Haunt's source note. */
  sample: string;
}

/** RFC 4180-ish: quoted fields, escaped quotes, commas or semicolons or tabs. */
export function parseCsv(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, "");
  const firstLine = clean.split(/\r?\n/, 1)[0] ?? "";
  const delim = [",", ";", "\t"].map((d) => ({ d, n: firstLine.split(d).length })).sort((a, b) => b.n - a.n)[0].d;
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let q = false;
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (q) {
      if (c === '"' && clean[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === delim) {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && clean[i + 1] === "\n") i++;
      row.push(cell);
      if (row.some((x) => x.trim())) rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim())) rows.push(row);
  return rows.map((r) => r.map((x) => x.trim()));
}

export function parseDate(raw: string): Date | null {
  const s = raw.trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return validDate(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{2,4})$/);
  if (m) {
    const a = +m[1];
    const b = +m[2];
    const y = +m[3] < 100 ? 2000 + +m[3] : +m[3];
    // Day-first only when it is unambiguous. Otherwise assume month-first.
    return a > 12 ? validDate(y, b, a) : validDate(y, a, b);
  }
  return null;
}

function validDate(y: number, mo: number, d: number): Date | null {
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d && y >= 1990 && y <= 2100 ? dt : null;
}

function parseAmount(raw: string): number | null {
  const neg = /^\(.*\)$/.test(raw.trim()) || /^-/.test(raw.trim());
  const cleaned = raw.replace(/[^0-9.,]/g, "");
  if (!cleaned) return null;
  // "1.234,56" (EU) vs "1,234.56" (US): the last separator is the decimal point.
  const lastComma = cleaned.lastIndexOf(",");
  const lastDot = cleaned.lastIndexOf(".");
  const normalized = lastComma > lastDot ? cleaned.replace(/\./g, "").replace(",", ".") : cleaned.replace(/,/g, "");
  const n = Number(normalized);
  if (!Number.isFinite(n)) return null;
  const minor = Math.round(n * 100);
  return neg ? -minor : minor;
}

const DATE_H = /date|posted|time/i;
const DESC_H = /desc|merchant|payee|name|memo|detail|narrat|reference|transaction/i;
const AMT_H = /^(amount|value|sum|total)$|amount|debit|withdraw|charge|paid out/i;

/** Finds the charges in a statement. Returns what it understood and what it skipped, so the UI can be honest. */
export function readCharges(rows: string[][]): { charges: Charge[]; skipped: number; error?: string } {
  if (rows.length < 2) return { charges: [], skipped: 0, error: "That file has no rows." };
  const header = rows[0];
  const dateCol = header.findIndex((h) => DATE_H.test(h));
  const descCol = header.findIndex((h, i) => i !== dateCol && DESC_H.test(h));
  const amtCols = header.map((h, i) => (AMT_H.test(h) && i !== dateCol ? i : -1)).filter((i) => i >= 0);
  if (dateCol < 0 || descCol < 0 || amtCols.length === 0) {
    return { charges: [], skipped: rows.length - 1, error: "Could not find date, description and amount columns. Check the first row has headers." };
  }
  const creditCol = header.findIndex((h) => /credit|deposit|paid in/i.test(h));
  const charges: Charge[] = [];
  let skipped = 0;
  const raws = rows.slice(1).map((r) => ({ r, amts: amtCols.map((c) => parseAmount(r[c] ?? "")) }));
  // If every amount is positive the statement lists outflows as positive numbers.
  const anyNegative = raws.some(({ amts }) => amts.some((a) => a !== null && a < 0));
  for (const { r, amts } of raws) {
    const date = parseDate(r[dateCol] ?? "");
    const desc = (r[descCol] ?? "").trim();
    const first = amts.find((a) => a !== null && a !== 0);
    if (!date || !desc || first === undefined || first === null) {
      skipped++;
      continue;
    }
    const isCredit = creditCol >= 0 && !!parseAmount(r[creditCol] ?? "");
    const outflow = anyNegative ? first < 0 : !isCredit;
    if (!outflow) {
      skipped++;
      continue;
    }
    charges.push({ date, description: desc, amountMinor: Math.abs(first) });
  }
  return { charges, skipped };
}

/** "NETFLIX.COM 8005551234 CA 03/04" -> "netflix". Strips processors, refs, digits and locations. */
export function normalizeMerchant(desc: string): string {
  return desc
    .toLowerCase()
    .replace(/\b(pos|debit|card|purchase|recurring|payment|pmt|ach|www|http|https|com|inc|llc|ltd|co|paypal|sq|tst|sp)\b/g, " ")
    .replace(/[*#@]/g, " ")
    .replace(/\b[a-z]{2}\b$/g, " ")
    .replace(/[0-9]+/g, " ")
    .replace(/[^a-z& ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .filter((w) => w.length > 1) // reference-code fragments such as the "p" in "SPOTIFY P1A2B3C"
    .slice(0, 2)
    .join(" ");
}

const titleCase = (s: string) => s.replace(/\b\w/g, (c) => c.toUpperCase());

export function cycleOf(gapDays: number): BillingCycle | null {
  if (gapDays >= 6 && gapDays <= 8) return "weekly";
  if (gapDays >= 26 && gapDays <= 35) return "monthly";
  if (gapDays >= 84 && gapDays <= 98) return "quarterly";
  if (gapDays >= 350 && gapDays <= 380) return "yearly";
  return null;
}

/**
 * A subscription is the same merchant charging a similar amount at a regular interval, at least twice.
 * One-off purchases, irregular visits and wildly varying amounts (groceries, fuel) are ignored.
 */
export function detectRecurring(charges: Charge[]): RecurringCandidate[] {
  const groups = new Map<string, Charge[]>();
  for (const c of charges) {
    const key = normalizeMerchant(c.description);
    if (key.length < 3) continue;
    groups.set(key, [...(groups.get(key) ?? []), c]);
  }
  const out: RecurringCandidate[] = [];
  for (const [key, list] of groups) {
    if (list.length < 2) continue;
    const sorted = [...list].sort((a, b) => a.date.getTime() - b.date.getTime());
    const gaps = sorted.slice(1).map((c, i) => (c.date.getTime() - sorted[i].date.getTime()) / 86_400_000);
    const cycles = gaps.map(cycleOf);
    const best = cycles.filter(Boolean).reduce<Record<string, number>>((m, c) => ((m[c!] = (m[c!] ?? 0) + 1), m), {});
    const [cycle, hits] = Object.entries(best).sort((a, b) => b[1] - a[1])[0] ?? [];
    if (!cycle || hits < Math.ceil(gaps.length * 0.6)) continue;
    const amounts = sorted.map((c) => c.amountMinor);
    const min = Math.min(...amounts);
    const max = Math.max(...amounts);
    if (max > min * 1.25) continue; // groceries and fuel vary; subscriptions do not
    const last = sorted[sorted.length - 1];
    out.push({ vendor: titleCase(key), amountMinor: last.amountMinor, cycle: cycle as BillingCycle, occurrences: sorted.length, lastSeen: last.date.toISOString(), sample: last.description });
  }
  return out.sort((a, b) => b.amountMinor - a.amountMinor);
}

export function analyzeStatement(text: string) {
  const parsed = readCharges(parseCsv(text));
  return { ...parsed, candidates: parsed.error ? [] : detectRecurring(parsed.charges) };
}
