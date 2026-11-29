const DAY_MS = 86_400_000;

export const toDate = (v: string | Date): Date => (v instanceof Date ? v : new Date(v));

export function addDays(d: Date, days: number): Date {
  return new Date(d.getTime() + days * DAY_MS);
}

const utcDay = (d: Date) => Math.floor(d.getTime() / DAY_MS);

/**
 * Calendar days (UTC) from `now` until `target`. Negative when in the past.
 * Calendar days, not elapsed hours, so "expires in 18 days" never flickers to 19 over a few milliseconds.
 */
export function daysUntil(target: string | Date, now: Date): number {
  return utcDay(toDate(target)) - utcDay(now);
}

/** Whole calendar months elapsed from `from` to `to` (never negative). */
export function monthsBetween(from: string | Date, to: Date): number {
  const a = toDate(from);
  let months = (to.getUTCFullYear() - a.getUTCFullYear()) * 12 + (to.getUTCMonth() - a.getUTCMonth());
  if (to.getUTCDate() < a.getUTCDate()) months -= 1;
  return Math.max(0, months);
}

/** Add calendar months, clamping the day so Jan 31 + 1 month is Feb 28, not Mar 3. */
export function addMonths(d: Date, months: number): Date {
  const r = new Date(d.getTime());
  const day = r.getUTCDate();
  r.setUTCDate(1);
  r.setUTCMonth(r.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth() + 1, 0)).getUTCDate();
  r.setUTCDate(Math.min(day, lastDay));
  return r;
}

export function formatDate(v: string | Date): string {
  return toDate(v).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}
