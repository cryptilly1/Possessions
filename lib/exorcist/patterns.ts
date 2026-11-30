import type { DarkPatternKind } from "@/lib/grimoire";

/** Names and plain explanations for each trick. Kept identical to PATTERNS in extension/exorcist.js (a unit test checks). */
export const DARK_PATTERNS: Record<DarkPatternKind, { label: string; why: string }> = {
  confirmshaming: { label: "Confirmshaming", why: "The way out is worded to make you feel foolish for leaving." },
  retention_bait: { label: "Retention bait", why: "A discount appears only once you try to leave." },
  false_urgency: { label: "False urgency", why: "A countdown pushes you to decide before you think." },
  prechecked: { label: "Pre-checked trap", why: "A box was ticked for you that would change what you asked for." },
  forced_survey: { label: "Forced survey", why: "You must answer questions before you are allowed to leave." },
  hidden_exit: { label: "Disguised exit", why: "The way out is small and faint next to the big offer." },
  pause_trap: { label: "Pause instead of cancel", why: "A pause keeps the subscription alive and billing again later." },
  roach_motel: { label: "Roach motel", why: "Easy to get in, many steps to get out." },
};

/** One entry per kind, in the order they were met. */
export function distinctPatterns<T extends { kind: DarkPatternKind }>(list: T[]): T[] {
  const seen = new Set<DarkPatternKind>();
  return list.filter((p) => (seen.has(p.kind) ? false : (seen.add(p.kind), true)));
}
