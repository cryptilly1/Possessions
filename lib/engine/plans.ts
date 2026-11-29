import type { HouseSnapshot, PlanId } from "@/lib/domain/types";

/**
 * Plans and entitlements. Checkout is deliberately absent: choosing a plan is free in demos
 * (PRODUCT.md: "keep checkout optional for demos"). Limits are still enforced, by the reducer,
 * so a limit means something even without payments.
 */
export interface Entitlements {
  label: string;
  priceLabel: string;
  workspace: "personal" | "pro" | "family" | "org";
  highlights: string[];
  manualSeance: boolean;
  autoSeance: boolean;
  /** Haunts that may be created per calendar month by statement import and Séance. */
  importQuota: number;
  /** Documents that may be kept as Evidence. */
  documentLimit: number;
  /** Reading receipts with the cauldron (OCR). Basic can still file and fill by hand. */
  ocr: boolean;
  intakeForward: boolean;
  sharedHouse: boolean;
  roles: boolean;
  /** Not built yet. Shown honestly as "arriving". */
  arriving: boolean;
}

export const PLANS: Record<PlanId, Entitlements> = {
  basic: {
    label: "Basic",
    priceLabel: "Free",
    workspace: "personal",
    highlights: ["Manual Séance", "10 imports a month", "15 documents"],
    manualSeance: true,
    autoSeance: false,
    importQuota: 10,
    documentLimit: 15,
    ocr: false,
    intakeForward: false,
    sharedHouse: false,
    roles: false,
    arriving: false,
  },
  pro: {
    label: "Pro",
    priceLabel: "Paid",
    workspace: "pro",
    highlights: ["Auto Séance", "Document OCR", "Intake forwarding", "200 imports a month", "1,000 documents"],
    manualSeance: true,
    autoSeance: true,
    importQuota: 200,
    documentLimit: 1000,
    ocr: true,
    intakeForward: true,
    sharedHouse: false,
    roles: false,
    arriving: false,
  },
  family: {
    label: "Family",
    priceLabel: "Paid",
    workspace: "family",
    highlights: ["Shared household", "Higher quotas", "Everything in Pro"],
    manualSeance: true,
    autoSeance: true,
    importQuota: 600,
    documentLimit: 5000,
    ocr: true,
    intakeForward: true,
    sharedHouse: true,
    roles: false,
    arriving: true,
  },
  org: {
    label: "Organization",
    priceLabel: "Paid",
    workspace: "org",
    highlights: ["Roles and seats", "Approval-gated operations", "Everything in Family"],
    manualSeance: true,
    autoSeance: true,
    importQuota: 3000,
    documentLimit: 20000,
    ocr: true,
    intakeForward: true,
    sharedHouse: true,
    roles: true,
    arriving: true,
  },
};

export const entitlementsOf = (s: HouseSnapshot): Entitlements => PLANS[s.house.plan];

export interface Usage {
  imports: { used: number; limit: number };
  documents: { used: number; limit: number };
}

/** Haunts created from statements and mailbox scans this calendar month (UTC). */
export function importsThisMonth(s: HouseSnapshot, now: Date): number {
  return s.haunts.filter(
    (h) =>
      (h.source === "import" || h.source === "seance") &&
      new Date(h.detectedAt).getUTCFullYear() === now.getUTCFullYear() &&
      new Date(h.detectedAt).getUTCMonth() === now.getUTCMonth(),
  ).length;
}

export function usage(s: HouseSnapshot, now: Date): Usage {
  const e = entitlementsOf(s);
  return {
    imports: { used: importsThisMonth(s, now), limit: e.importQuota },
    documents: { used: s.evidence.length, limit: e.documentLimit },
  };
}

export function upgradeHint(s: HouseSnapshot): string {
  return s.house.plan === "basic" ? " Choose Pro in Sanctum for more." : " Choose a larger plan in Sanctum for more.";
}
