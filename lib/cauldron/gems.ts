import type { ExtractedFields } from "@/lib/domain/types";
import { formatDate } from "@/lib/engine/time";
import { formatMoney } from "@/lib/engine/money";

export type GemTone = "amethyst" | "emerald" | "topaz" | "ruby" | "sapphire";

export interface Gem {
  key: string;
  label: string;
  value: string;
  tone: GemTone;
}

/** One gem per fact the reader found, in the order a person would read a receipt. */
export function gemsFor(f: ExtractedFields | null | undefined, fallbackCurrency = "USD"): Gem[] {
  if (!f) return [];
  const g: Gem[] = [];
  if (f.vendor) g.push({ key: "vendor", label: "Vendor", value: f.vendor, tone: "amethyst" });
  if (f.productName) g.push({ key: "productName", label: "Product", value: f.productName, tone: "sapphire" });
  if (f.amountMinor) g.push({ key: "amountMinor", label: "Amount", value: formatMoney(f.amountMinor, f.currency ?? fallbackCurrency), tone: "emerald" });
  if (f.cycle) g.push({ key: "cycle", label: "Billing", value: f.cycle, tone: "topaz" });
  if (f.purchaseDate) g.push({ key: "purchaseDate", label: "Purchased", value: formatDate(f.purchaseDate), tone: "topaz" });
  if (f.renewalDate) g.push({ key: "renewalDate", label: "Renews", value: formatDate(f.renewalDate), tone: "ruby" });
  if (f.warrantyMonths) g.push({ key: "warrantyMonths", label: "Warranty", value: `${f.warrantyMonths} months`, tone: "emerald" });
  if (f.model) g.push({ key: "model", label: "Model", value: f.model, tone: "sapphire" });
  if (f.serial) g.push({ key: "serial", label: "Serial", value: f.serial, tone: "ruby" });
  return g;
}

/** Positions on an arc above the pot, as percentages of the scene box. Evenly spread, never overlapping the pot. */
export function arcPositions(n: number, potX: number, potY: number): { x: number; y: number }[] {
  if (n <= 0) return [];
  const out: { x: number; y: number }[] = [];
  const start = Math.PI * 0.86;
  const end = Math.PI * 0.14;
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1);
    const a = start + (end - start) * t;
    // Two tiers keep long labels from colliding when there are many gems.
    const tier = n > 5 && i % 2 === 1 ? 0.62 : 1;
    out.push({ x: (potX + Math.cos(a) * 0.4 * tier) * 100, y: (potY - Math.sin(a) * 0.5 * tier - 0.05) * 100 });
  }
  return out;
}
