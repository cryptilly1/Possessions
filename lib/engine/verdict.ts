import type { Feeder, HouseSnapshot } from "@/lib/domain/types";
import { feederMonthly, monthsWithoutUse, nextRenewal, unobservedChannels, usageContext, usageState, validAttestation } from "./feeders";
import { formatMoney } from "./money";
import { formatDate, toDate } from "./time";

export type VerdictKind = "safe_to_exorcise" | "investigate" | "caution" | "keep";

export interface Verdict {
  kind: VerdictKind;
  /** Shouted headline, e.g. "SAFE TO EXORCISE". */
  headline: string;
  /** Plain next action. Always present: scare, then make the next tap obvious. */
  action: string;
  reason: string;
  cancelBefore?: string;
  savesPerMonthMinor: number;
  savesPerYearMinor: number;
  /** Titles of the evidence that supports this verdict. */
  evidenceFound: string[];
  /** True when the House cannot tell whether the feeder is used and the user should say so. */
  needsUsageAnswer: boolean;
}

const HEADLINE: Record<VerdictKind, string> = {
  safe_to_exorcise: "SAFE TO EXORCISE",
  investigate: "INVESTIGATE FIRST",
  caution: "EXORCISE WITH CAUTION",
  keep: "LET IT LIVE",
};

/**
 * Evidence is what lets the system decide which exorcisms are safe.
 * A dormant feeder is only SAFE when we can show proof and a way out.
 */
export function feederVerdict(f: Feeder, s: HouseSnapshot, now: Date): Verdict {
  const monthly = feederMonthly(f);
  const yearly = monthly * 12;
  const evidence = s.evidence.filter((e) => e.possessionId === f.id || f.evidenceIds.includes(e.id));
  const evidenceFound = evidence.map((e) => e.title);
  const hasCancelPath = Boolean(f.cancelUrl || f.cancelSteps?.length);
  const renewal = nextRenewal(f, now);
  const cancelBefore = renewal ? formatDate(renewal) : undefined;
  const currency = f.currency;

  const ctx = usageContext(s);
  const usage = usageState(f, now, ctx);

  const common = {
    needsUsageAnswer: false,
    savesPerMonthMinor: monthly,
    savesPerYearMinor: yearly,
    evidenceFound,
    cancelBefore,
  };

  if (f.status === "defeated") {
    return {
      ...common,
      kind: "keep",
      headline: "EXORCISED",
      action: "Nothing left to do. This creature is in the Graveyard.",
      reason: f.recoveredMinor
        ? `Exorcised. ${formatMoney(f.recoveredMinor, currency)} recovered.`
        : "Exorcised.",
      savesPerMonthMinor: 0,
      savesPerYearMinor: 0,
    };
  }

  if (usage === "in_use") {
    return {
      ...common,
      kind: "keep",
      headline: HEADLINE.keep,
      action: "No action needed. You are using this.",
      reason: f.lastUsedAt
        ? `Last meaningful use ${formatDate(f.lastUsedAt)}.`
        : "Used recently enough to be worth its cost.",
      savesPerMonthMinor: 0,
      savesPerYearMinor: 0,
    };
  }

  const idle = monthsWithoutUse(f, now);

  if (usage === "unknown") {
    // Never call something wasteful that we cannot see being used.
    const hidden = unobservedChannels(f, ctx);
    const where = hidden.length
      ? `your ${hidden.map((c) => (c === "desktop" ? "desktop app" : c === "mobile" ? "phone" : "browser")).join(" and ")}`
      : "how you use it, since an app or a phone leaves no trace in a browser";
    return {
      ...common,
      needsUsageAnswer: true,
      kind: "investigate",
      headline: "CAN'T TELL IF YOU USE IT",
      action: `Tell the House: do you still use ${f.name}?`,
      reason: `There is no recorded use of ${f.name} for ${idle} month${idle === 1 ? "" : "s"}, but the House cannot see ${where}. It will not call this wasteful until you say so.`,
      savesPerMonthMinor: 0,
      savesPerYearMinor: 0,
    };
  }

  const confirmed = validAttestation(f, now);
  const idleText = `You've paid for this for ${idle} month${idle === 1 ? "" : "s"} without opening the service.${confirmed ? ` You confirmed on ${formatDate(confirmed)} that you have not used it.` : ""}`;

  if (f.commitmentEndsAt && toDate(f.commitmentEndsAt).getTime() > now.getTime()) {
    return {
      ...common,
      kind: "caution",
      headline: HEADLINE.caution,
      action: `Wait until ${formatDate(f.commitmentEndsAt)}, then cancel.`,
      reason: `${idleText} A commitment runs to ${formatDate(f.commitmentEndsAt)}; cancelling earlier may cost a fee.`,
    };
  }

  if (!hasCancelPath || evidence.length === 0) {
    const missing = [!evidence.length && "proof of purchase", !hasCancelPath && "a known cancel path"]
      .filter(Boolean)
      .join(" and ");
    return {
      ...common,
      kind: "investigate",
      headline: HEADLINE.investigate,
      action: "Drop the receipt into the cauldron so the Dungeon can confirm the plan and the way out.",
      reason: `${idleText} The Dungeon still needs ${missing}.`,
    };
  }

  return {
    ...common,
    kind: "safe_to_exorcise",
    headline: HEADLINE.safe_to_exorcise,
    action: cancelBefore
      ? `Cancel before ${cancelBefore} to avoid the next charge.`
      : "Cancel now to stop the drain.",
    reason: `${idleText} Receipt and cancel path confirmed. Cancelling saves ${formatMoney(yearly, currency)} a year.`,
  };
}
