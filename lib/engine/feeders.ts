import type { BillingCycle, Feeder, HouseSnapshot, UsageChannel } from "@/lib/domain/types";
import { isFeeder } from "@/lib/domain/types";
import { addDays, addMonths, daysUntil, monthsBetween, toDate } from "./time";

/** A feeder with no meaningful use for this many whole months is dormant. */
export const DORMANT_MONTHS = 2;
/** A price increase stays flagged as a mutation for this many days. */
export const MUTATION_WINDOW_DAYS = 60;
/** A renewal within this many days is a RITUAL SOON. */
export const RITUAL_SOON_DAYS = 14;

export function monthlyMinor(amountMinor: number, cycle: BillingCycle): number {
  switch (cycle) {
    case "weekly":
      return Math.round((amountMinor * 52) / 12);
    case "monthly":
      return amountMinor;
    case "quarterly":
      return Math.round(amountMinor / 3);
    case "yearly":
      return Math.round(amountMinor / 12);
  }
}

export const feederMonthly = (f: Feeder): number => monthlyMinor(f.amountMinor, f.cycle);

export function activeFeeders(s: HouseSnapshot): Feeder[] {
  return s.possessions.filter(isFeeder).filter((f) => f.status === "active");
}

export function defeatedFeeders(s: HouseSnapshot): Feeder[] {
  return s.possessions.filter(isFeeder).filter((f) => f.status === "defeated");
}

/** Total monthly drain in the House currency. Feeders billed in another currency are reported separately. */
export function monthlyDrain(s: HouseSnapshot): {
  totalMinor: number;
  currency: string;
  foreign: Feeder[];
  lines: { feeder: Feeder; monthlyMinor: number }[];
} {
  const currency = s.house.currency;
  const lines = activeFeeders(s)
    .filter((f) => f.currency === currency)
    .map((feeder) => ({ feeder, monthlyMinor: feederMonthly(feeder) }))
    .sort((a, b) => b.monthlyMinor - a.monthlyMinor);
  return {
    totalMinor: lines.reduce((sum, l) => sum + l.monthlyMinor, 0),
    currency,
    foreign: activeFeeders(s).filter((f) => f.currency !== currency),
    lines,
  };
}

export function monthsActive(f: Feeder, now: Date): number {
  return monthsBetween(f.startedAt, f.defeatedAt ? toDate(f.defeatedAt) : now);
}

/** Estimated lifetime spend, honouring price changes. Counts whole months per price segment. */
export function lifetimeSpend(f: Feeder, now: Date): number {
  const end = f.defeatedAt ? toDate(f.defeatedAt) : now;
  const history = f.priceHistory.length
    ? [...f.priceHistory].sort((a, b) => toDate(a.at).getTime() - toDate(b.at).getTime())
    : [{ at: f.startedAt, amountMinor: f.amountMinor }];
  let total = 0;
  for (let i = 0; i < history.length; i++) {
    const segStart = history[i].at;
    const segEnd = i + 1 < history.length ? toDate(history[i + 1].at) : end;
    const months = monthsBetween(segStart, segEnd);
    total += months * monthlyMinor(history[i].amountMinor, f.cycle);
  }
  return total;
}

/** Whole months since last meaningful use. Never used counts from the start date. */
export function monthsWithoutUse(f: Feeder, now: Date): number {
  return monthsBetween(f.lastUsedAt ?? f.startedAt, now);
}

/**
 * What the House can actually observe. The browser extension sees visits to a service's website, and nothing
 * else: not a desktop app, not a phone. Nothing here is guessed.
 */
export interface UsageContext {
  observed: readonly UsageChannel[];
}

export const NO_OBSERVATION: UsageContext = { observed: [] };

export function usageContext(s: Pick<HouseSnapshot, "house">): UsageContext {
  // The browser is only "watched" if visits are actually being reported. An installed extension that reports
  // checkouts but not visits proves nothing about use.
  return { observed: s.house.crossing.webVisitsObserved ? ["web"] : [] };
}

/** A confirmation from the user counts for this long before the House asks again. */
export const ATTESTATION_DAYS = 60;

/** The date the user confirmed non-use, if that confirmation still counts. Any use recorded after it voids it. */
export function validAttestation(f: Feeder, now: Date): Date | null {
  if (!f.usageAttestedAt) return null;
  const at = toDate(f.usageAttestedAt);
  const lastUse = f.lastUsedAt ? toDate(f.lastUsedAt).getTime() : -Infinity;
  const age = now.getTime() - at.getTime();
  return at.getTime() >= lastUse && age >= 0 && age <= ATTESTATION_DAYS * 86_400_000 ? at : null;
}

export type UsageState = "in_use" | "dormant" | "unknown";

/**
 * Is this feeder being used? Three honest answers, not two.
 *
 *   in_use   used within the last two months
 *   dormant  unused for two months AND the House has a reason to be sure: the user confirmed it recently,
 *            or every place the user says they use it is a place the House can watch
 *   unknown  unused on record, but the House cannot see how it is really used
 *
 * "Unknown" matters: a Mac app, a phone app or a smart TV leaves no trace in the browser. Calling that
 * "dormant" would tell someone to cancel a service they use every day.
 */
export function usageState(f: Feeder, now: Date, ctx: UsageContext): UsageState {
  if (f.status !== "active") return "in_use";
  if (monthsWithoutUse(f, now) < DORMANT_MONTHS) return "in_use";

  const attested = validAttestation(f, now) !== null;
  const channels = f.usageChannels ?? [];
  const fullyObserved = channels.length > 0 && channels.every((c) => ctx.observed.includes(c));
  return attested || fullyObserved ? "dormant" : "unknown";
}

export const isDormant = (f: Feeder, now: Date, ctx: UsageContext): boolean => usageState(f, now, ctx) === "dormant";

/** Channels the user said they use that the House has no way to see. */
export function unobservedChannels(f: Feeder, ctx: UsageContext): UsageChannel[] {
  return (f.usageChannels ?? []).filter((c) => !ctx.observed.includes(c));
}

export interface Mutation {
  fromMinor: number;
  toMinor: number;
  at: string;
  pctIncrease: number;
}

/** A recent price increase, or null. */
export function mutation(f: Feeder, now: Date): Mutation | null {
  if (f.status !== "active" || f.priceHistory.length < 2) return null;
  const sorted = [...f.priceHistory].sort((a, b) => toDate(a.at).getTime() - toDate(b.at).getTime());
  const prev = sorted[sorted.length - 2];
  const last = sorted[sorted.length - 1];
  if (last.amountMinor <= prev.amountMinor) return null;
  const ageDays = -daysUntil(last.at, now);
  if (ageDays > MUTATION_WINDOW_DAYS || ageDays < 0) return null;
  return {
    fromMinor: prev.amountMinor,
    toMinor: last.amountMinor,
    at: last.at,
    pctIncrease: Math.round(((last.amountMinor - prev.amountMinor) / prev.amountMinor) * 100),
  };
}

export type FeederBadge = "MUTATION" | "DORMANT_BUT_ALIVE" | "USAGE_UNKNOWN" | "RITUAL_SOON" | "FEEDING" | "DEFEATED";

export const BADGE_LABEL: Record<FeederBadge, string> = {
  MUTATION: "THE CREATURE HAS GROWN",
  DORMANT_BUT_ALIVE: "DORMANT BUT ALIVE",
  USAGE_UNKNOWN: "CAN'T TELL IF YOU USE IT",
  RITUAL_SOON: "RENEWAL RITUAL SOON",
  FEEDING: "FEEDING",
  DEFEATED: "EXORCISED",
};

export function feederBadges(f: Feeder, now: Date, ctx: UsageContext): FeederBadge[] {
  if (f.status === "defeated") return ["DEFEATED"];
  const badges: FeederBadge[] = [];
  if (mutation(f, now)) badges.push("MUTATION");
  const usage = usageState(f, now, ctx);
  if (usage === "dormant") badges.push("DORMANT_BUT_ALIVE");
  if (usage === "unknown") badges.push("USAGE_UNKNOWN");
  if (f.nextRenewalAt) {
    const d = daysUntil(f.nextRenewalAt, now);
    if (d >= 0 && d <= RITUAL_SOON_DAYS) badges.push("RITUAL_SOON");
  }
  if (badges.length === 0) badges.push("FEEDING");
  return badges;
}

export interface DrainPoint {
  /** End of the month this point describes. */
  at: string;
  label: string;
  totalMinor: number;
}

/** Monthly drain at the end of each of the last `months` months, honouring start dates, price changes and exorcisms. */
export function drainSeries(s: HouseSnapshot, now: Date, months = 12): DrainPoint[] {
  const feeders = s.possessions.filter(isFeeder).filter((f) => f.currency === s.house.currency);
  const points: DrainPoint[] = [];
  for (let i = months - 1; i >= 0; i--) {
    const at = addMonths(now, -i);
    let total = 0;
    for (const f of feeders) {
      if (toDate(f.startedAt).getTime() > at.getTime()) continue;
      if (f.defeatedAt && toDate(f.defeatedAt).getTime() <= at.getTime()) continue;
      const history = f.priceHistory.length
        ? [...f.priceHistory].sort((a, b) => toDate(a.at).getTime() - toDate(b.at).getTime())
        : [{ at: f.startedAt, amountMinor: f.amountMinor }];
      const price = [...history].reverse().find((h) => toDate(h.at).getTime() <= at.getTime()) ?? history[0];
      total += monthlyMinor(price.amountMinor, f.cycle);
    }
    points.push({
      at: at.toISOString(),
      label: at.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" }),
      totalMinor: total,
    });
  }
  return points;
}

/** The next billing date strictly in the future, rolled forward from the stored renewal date. */
export function nextRenewal(f: Feeder, now: Date): Date | null {
  if (!f.nextRenewalAt) return null;
  let d = toDate(f.nextRenewalAt);
  let guard = 0;
  while (d.getTime() < now.getTime() && guard++ < 1000) {
    d = f.cycle === "weekly" ? addDays(d, 7) : addMonths(d, { monthly: 1, quarterly: 3, yearly: 12 }[f.cycle]);
  }
  return d;
}
