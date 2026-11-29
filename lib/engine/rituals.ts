import type { HouseSnapshot, Possession, Ritual, RitualCategory } from "@/lib/domain/types";
import { nextRenewal } from "./feeders";
import { addDays, daysUntil, toDate } from "./time";

function categoryOf(p: Possession): RitualCategory {
  switch (p.kind) {
    case "feeder":
      return "money";
    case "ward":
      return "safety";
    default:
      return "compliance";
  }
}

function targetOf(p: Possession, now: Date): { at: Date; label: string } | null {
  if (p.kind === "feeder") {
    if (p.status !== "active") return null;
    const d = nextRenewal(p, now);
    return d ? { at: d, label: `Renewal of ${p.name}` } : null;
  }
  if (p.status !== "active" || !("expiresAt" in p) || !p.expiresAt) return null;
  return { at: toDate(p.expiresAt), label: p.kind === "ward" ? `Ward on ${p.name} ends` : `${p.name} expires` };
}

/**
 * One derived ritual per target: it fires at the earliest default offset that is still ahead of us.
 * With defaults [1,3,7,14,30] and 18 days left, the omen fires at "14 days before", i.e. in 4 days.
 */
export function deriveRituals(s: HouseSnapshot, now: Date): Ritual[] {
  const offsets = [...s.house.settings.ritualDefaults].sort((a, b) => b - a);
  const out: Ritual[] = [];
  for (const p of s.possessions) {
    const target = targetOf(p, now);
    if (!target) continue;
    const daysToTarget = daysUntil(target.at, now);
    // Largest offset that still lands in the future; otherwise fire now.
    const offset = offsets.find((o) => daysToTarget - o >= 0);
    const dueAt = offset === undefined ? now : addDays(target.at, -offset);
    out.push({
      id: `derived:${p.id}`,
      houseId: s.house.id,
      possessionId: p.id,
      label: target.label,
      dueAt: dueAt.toISOString(),
      category: categoryOf(p),
      status: "pending",
      origin: "derived",
    });
  }
  return out;
}

/** Derived rituals overlaid with stored state (done, snoozed) plus user-made rituals. */
export function computeRituals(s: HouseSnapshot, now: Date): Ritual[] {
  const stored = new Map(s.rituals.map((r) => [r.id, r]));
  const derived = deriveRituals(s, now).map((d) => {
    const st = stored.get(d.id);
    if (!st) return d;
    return { ...d, status: st.status, snoozedUntil: st.snoozedUntil };
  });
  const derivedIds = new Set(derived.map((d) => d.id));
  const userMade = s.rituals.filter((r) => !derivedIds.has(r.id) && !r.id.startsWith("derived:"));
  return [...derived, ...userMade].sort((a, b) => toDate(a.dueAt).getTime() - toDate(b.dueAt).getTime());
}

export type RitualFilter = "all" | "today" | "week" | "overdue" | RitualCategory;

/** A snoozed ritual is hidden until its snooze ends. */
export function isVisible(r: Ritual, now: Date): boolean {
  if (r.status === "done") return false;
  if (r.status === "snoozed" && r.snoozedUntil) return toDate(r.snoozedUntil).getTime() <= now.getTime();
  return r.status !== "snoozed";
}

export function filterRituals(list: Ritual[], filter: RitualFilter, now: Date): Ritual[] {
  const open = list.filter((r) => isVisible(r, now));
  const d = (r: Ritual) => daysUntil(r.dueAt, now);
  switch (filter) {
    case "all":
      return open;
    case "today":
      return open.filter((r) => d(r) <= 1 && d(r) >= 0);
    case "week":
      return open.filter((r) => d(r) >= 0 && d(r) <= 7);
    case "overdue":
      return open.filter((r) => d(r) < 0);
    default:
      return open.filter((r) => r.category === filter);
  }
}

/** Rituals on the horizon, for "what hits in the next 30 days?". */
export function ritualsWithin(s: HouseSnapshot, now: Date, days: number): Ritual[] {
  return computeRituals(s, now).filter((r) => isVisible(r, now) && daysUntil(r.dueAt, now) <= days);
}
