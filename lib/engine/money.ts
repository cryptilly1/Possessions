/** Format integer minor units for display. Uses a currency symbol, not the raw code, where Intl knows one. */
export function formatMoney(amountMinor: number, currency: string, opts?: { compact?: boolean }): string {
  const major = amountMinor / 100;
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      currencyDisplay: "narrowSymbol",
      minimumFractionDigits: opts?.compact && Number.isInteger(major) ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(major);
  } catch {
    return `${major.toFixed(2)} ${currency}`;
  }
}

/** Parse a user-typed amount such as "19.99" or "1,299.50" into minor units. Returns null if invalid. */
export function parseMoney(input: string): number | null {
  const cleaned = input.replace(/[^0-9.]/g, "");
  if (!cleaned || (cleaned.match(/\./g)?.length ?? 0) > 1) return null;
  const n = Number(cleaned);
  if (!Number.isFinite(n)) return null;
  return Math.round(n * 100);
}
