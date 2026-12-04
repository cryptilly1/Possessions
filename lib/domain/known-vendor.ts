import type { BillingCycle, HouseSnapshot, Possession } from "./types";

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const compact = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const day = (s: string | undefined) => (s ? s.slice(0, 10) : "");
/** Two prices are the same plan when they are within 5% of each other. */
const close = (a: number, b: number) => Math.abs(a - b) <= Math.max(a, b) * 0.05;

function matchesVendor(p: Possession, v: string): boolean {
  if (p.status !== "active") return false;
  const name = norm(p.name);
  const brand = norm(p.brand ?? "");
  const first = (x: string) => x.split(" ")[0];
  return name.includes(v) || v.includes(first(name)) || (brand !== "" && (brand.includes(v) || v.includes(brand)));
}

/** Is this vendor already a live possession? Matches on name or brand, either containing the other's first word. */
export function ownedVendor(s: Pick<HouseSnapshot, "possessions">, vendor: string): boolean {
  const v = norm(vendor);
  if (!v) return false;
  return s.possessions.some((p) => matchesVendor(p, v));
}

/** What the Séance knows about one plan, to compare with what the House already holds. */
export interface PlanProbe {
  vendor: string;
  amountMinor?: number;
  currency?: string;
  cycle?: BillingCycle;
  signals?: string[];
  /** Receipt or order numbers seen in the mail. */
  orderRefs?: string[];
  /** YYYY-MM-DD of the mail. */
  dates?: string[];
}

export interface HeldPlan {
  name: string;
  amountMinor: number;
  currency: string;
  cycle: BillingCycle;
}

/**
 * Is this plan already in the House? One company can hold several plans (a personal plan and a family plan), so
 * the vendor name alone is not enough.
 *  - "same": a receipt or order number on file matches, or a receipt date matches a record with a compatible price,
 *    or the price and cycle match a feeder, or the mail gives no price to tell plans apart.
 *  - "other_plan": the company is in the House but at a different price. `held` says what the House already has.
 *  - "none": the company is not in the House.
 */
export function ownedPlan(
  s: Pick<HouseSnapshot, "possessions" | "evidence">,
  probe: PlanProbe,
): { state: "same" | "other_plan" | "none"; held?: HeldPlan[] } {
  const v = norm(probe.vendor);
  const owners = v ? s.possessions.filter((p) => matchesVendor(p, v)) : [];
  if (!owners.length) return { state: "none" };
  // A price change is news about the plan the House already holds.
  if (probe.signals?.includes("price_change")) return { state: "same" };

  const ids = new Set(owners.map((p) => p.id));
  const evidence = s.evidence.filter((e) => (e.possessionId && ids.has(e.possessionId)) || owners.some((p) => p.evidenceIds.includes(e.id)));

  // 1. A receipt or order number that is already on file.
  const refs = (probe.orderRefs ?? []).map(compact).filter(Boolean);
  if (refs.length) {
    const haystack = [...owners.flatMap((p) => [p.name, p.notes ?? ""]), ...evidence.flatMap((e) => [e.title, e.fileName, e.note ?? ""])].map(compact).join(" ");
    if (refs.some((r) => haystack.includes(r))) return { state: "same" };
  }

  // 2. The same date as a receipt or a start date on file, unless that record clearly has another price.
  const dates = new Set((probe.dates ?? []).map(day).filter(Boolean));
  if (dates.size) {
    const known: { date: string; amountMinor?: number }[] = [
      ...evidence.flatMap((e) => [e.extracted?.purchaseDate, e.extracted?.renewalDate].map((d) => ({ date: day(d), amountMinor: e.extracted?.amountMinor }))),
      ...owners.map((p) => (p.kind === "feeder" ? { date: day(p.startedAt), amountMinor: p.amountMinor } : { date: "" })),
    ];
    const compatible = (k: { amountMinor?: number }) => probe.amountMinor === undefined || k.amountMinor === undefined || close(k.amountMinor, probe.amountMinor);
    if (known.some((k) => k.date && dates.has(k.date) && compatible(k))) return { state: "same" };
  }

  // 3. Price and cycle. Without a price in the mail, plans cannot be told apart, so it counts as the one held.
  if (probe.amountMinor === undefined) return { state: "same" };
  const feeders = owners.filter((p): p is Extract<Possession, { kind: "feeder" }> => p.kind === "feeder");
  if (feeders.length < owners.length) return { state: "same" }; // a ward, license or document from the same company
  const match = feeders.some((f) => (!probe.currency || f.currency === probe.currency) && close(f.amountMinor, probe.amountMinor!) && (!probe.cycle || probe.cycle === f.cycle));
  if (match) return { state: "same" };
  return { state: "other_plan", held: feeders.map((f) => ({ name: f.name, amountMinor: f.amountMinor, currency: f.currency, cycle: f.cycle })) };
}

/** Is a haunt for this exact plan already waiting? A different price from the same company is another plan. */
export function queuedPlan(s: Pick<HouseSnapshot, "haunts">, probe: PlanProbe): boolean {
  const v = norm(probe.vendor);
  return s.haunts.some(
    (h) =>
      h.status === "pending" &&
      norm(h.vendor ?? "") === v &&
      (probe.amountMinor === undefined || h.amountMinor === undefined || (close(h.amountMinor, probe.amountMinor) && (!probe.currency || !h.currency || h.currency === probe.currency))),
  );
}

/** Is a haunt for this vendor already waiting for judgment? */
export function queuedVendor(s: Pick<HouseSnapshot, "haunts">, vendor: string): boolean {
  const v = norm(vendor);
  return s.haunts.some((h) => h.status === "pending" && norm(h.vendor ?? "") === v);
}
