import type { HouseSnapshot } from "@/lib/domain/types";

export interface CrossingStep {
  id: "named" | "summon" | "tour" | "evidence" | "seance" | "extension";
  label: string;
  detail: string;
  done: boolean;
  href?: string;
  /** Steps that depend on a real connection are never auto-ticked. */
  needsConnection?: boolean;
}

/**
 * The first-run checklist. Séance and extension steps are only done when a real connection exists:
 * the product never claims "done" for something it did not do (PRODUCT.md, honest MVP gaps).
 */
export function crossingSteps(s: HouseSnapshot): CrossingStep[] {
  const c = s.house.crossing;
  return [
    { id: "named", label: "Name the House", detail: "Give your House a name and a currency.", done: c.houseNamed, href: "/sanctum" },
    { id: "summon", label: "Make your first summon", detail: "Add one feeder, ward or document.", done: c.firstSummon || s.possessions.length > 0 },
    { id: "evidence", label: "Drop in your first evidence", detail: "A receipt, invoice or warranty.", done: s.evidence.length > 0, href: "/evidence" },
    { id: "tour", label: "Meet the ghost guide", detail: "A short tour of the three buttons that matter.", done: c.ghostTourSeen },
    { id: "seance", label: "Connect a Séance", detail: "Let the House find receipts in your mailbox.", done: c.seanceConnected, href: "/seance", needsConnection: true },
    { id: "extension", label: "Install the haunt extension", detail: "Catch checkouts and subscription pages as they happen.", done: c.extensionConnected, href: "/extension", needsConnection: true },
  ];
}

export const crossingComplete = (s: HouseSnapshot) => crossingSteps(s).every((x) => x.done);
export const crossingProgress = (s: HouseSnapshot) => {
  const steps = crossingSteps(s);
  return { done: steps.filter((x) => x.done).length, total: steps.length };
};
