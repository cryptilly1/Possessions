import type { License, Possession, Relic, Ward } from "@/lib/domain/types";
import { daysUntil, formatDate } from "./time";

/** A ward with this many days left or fewer is weakening. */
export const WARD_WEAKENING_DAYS = 30;
/** Within this many days the weakening is severe. */
export const WARD_SEVERE_DAYS = 7;
/** Licenses and relics become a compliance concern this far ahead. */
export const COMPLIANCE_LOOKAHEAD_DAYS = 60;

export type WardState = "active" | "weakening" | "expired";

export interface WardStatus {
  state: WardState;
  daysLeft: number;
  label: string;
  message: string;
}

export function wardStatus(w: Ward, now: Date): WardStatus {
  const daysLeft = daysUntil(w.expiresAt, now);
  if (daysLeft < 0) {
    return {
      state: "expired",
      daysLeft,
      label: "WARD BROKEN",
      message: `Coverage ended ${formatDate(w.expiresAt)}. This object stands unprotected.`,
    };
  }
  if (daysLeft <= WARD_WEAKENING_DAYS) {
    return {
      state: "weakening",
      daysLeft,
      label: "WARD WEAKENING",
      message: `Warranty expires in ${daysLeft} day${daysLeft === 1 ? "" : "s"}.`,
    };
  }
  return {
    state: "active",
    daysLeft,
    label: `WARD ACTIVE UNTIL ${formatDate(w.expiresAt)}`,
    message: `${daysLeft} days of protection remain.`,
  };
}

export type ExpiryState = "valid" | "expiring" | "expired" | "none";

export interface ExpiryStatus {
  state: ExpiryState;
  daysLeft: number | null;
}

/** Status for licenses and relics. */
export function expiryStatus(p: License | Relic, now: Date): ExpiryStatus {
  if (!p.expiresAt) return { state: "none", daysLeft: null };
  const daysLeft = daysUntil(p.expiresAt, now);
  if (daysLeft < 0) return { state: "expired", daysLeft };
  if (daysLeft <= COMPLIANCE_LOOKAHEAD_DAYS) return { state: "expiring", daysLeft };
  return { state: "valid", daysLeft };
}

export function expiryDateOf(p: Possession): string | undefined {
  if (p.kind === "feeder") return p.nextRenewalAt;
  return p.expiresAt;
}

/** Straight-line depreciation: 20% of the price per year, never below 20%. A rough guide, labelled as an estimate in the UI. */
export function estimatedValueMinor(w: Ward, now: Date): number | null {
  if (!w.purchasePriceMinor) return null;
  const years = Math.max(0, (now.getTime() - new Date(w.startsAt).getTime()) / (365.25 * 86_400_000));
  const factor = Math.max(0.2, 1 - 0.2 * years);
  return Math.round(w.purchasePriceMinor * factor);
}
