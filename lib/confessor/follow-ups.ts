import type { HouseOp } from "@/lib/domain/ops";
import type { Feeder, HouseSnapshot } from "@/lib/domain/types";
import { feederVerdict } from "@/lib/engine";
import { SUGGESTED_INTENTS } from "./canned";
import { allowed } from "./toolkit";

/** A next step offered under an answer. Asking sends a question, going opens a page, an answer records the user's choice. */
export type Pill =
  | { kind: "ask"; label: string; text: string }
  | { kind: "go"; label: string; href: string }
  | { kind: "answer"; label: string; op: HouseOp; done: string };

const short = (name: string) => {
  // "Exafunction, Inc. Windsurf Pro" reads better as "Windsurf Pro".
  const n = name.replace(/^[^,]+,\s*(inc|llc|ltd|corp)\.?\s+/i, "").trim();
  return n.length > 24 ? `${n.slice(0, 22).trim()}…` : n;
};

function candidates(s: HouseSnapshot, now: Date) {
  return s.possessions
    .filter((p): p is Feeder => p.kind === "feeder" && p.status === "active")
    .map((f) => ({ f, v: feederVerdict(f, s, now) }))
    .filter(({ v }) => v.needsUsageAnswer || v.kind === "safe_to_exorcise")
    .sort((a, b) => b.v.savesPerYearMinor - a.v.savesPerYearMinor);
}

/**
 * The follow-ups for one answer: what the House tools were used for, and what the person asked.
 * Deterministic and built from the House itself, so a pill never offers something that is not there.
 */
export function followUps({ tools, asked, snapshot, now }: { tools: string[]; asked: string; snapshot: HouseSnapshot; now: Date }): Pill[] {
  const q = asked.toLowerCase();
  const has = (t: string) => tools.includes(t);
  const out: Pill[] = [];
  // Pills follow the same AI privacy rules as the Confessor: a closed category is never named.
  const may = (c: Parameters<typeof allowed>[1]) => allowed(snapshot, c);

  if (may("feeders") && (has("exorcise_candidates") || /exorcis|cancel|idle|unused|waste|not using|stop paying/.test(q))) {
    for (const { f, v } of candidates(snapshot, now).slice(0, 2)) {
      if (v.needsUsageAnswer) {
        out.push({ kind: "answer", label: `I still use ${short(f.name)}`, op: { type: "usage.report", id: f.id, answer: "used" }, done: `Noted: you still use ${short(f.name)}. It stays alive.` });
        out.push({ kind: "answer", label: `I haven't used ${short(f.name)}`, op: { type: "usage.report", id: f.id, answer: "unused" }, done: `Noted: ${short(f.name)} is idle. The Dungeon can prepare its exorcism.` });
      } else {
        out.push({ kind: "go", label: `Exorcise ${short(f.name)}`, href: `/dungeon/rites#rite:exorcise:${f.id}` });
      }
    }
    out.push({ kind: "go", label: "Open the Feeding Room", href: "/dungeon?room=feeding" });
  }
  if (may("feeders") && (has("monthly_drain") || /drain|feeding|spend|cost|bleed/.test(q))) {
    out.push({ kind: "ask", label: "What can I exorcise?", text: "What can I exorcise?" });
    out.push({ kind: "ask", label: "Which feeder grew?", text: "Which of my subscriptions got more expensive?" });
    out.push({ kind: "go", label: "Open Feeders", href: "/feeders" });
  }
  if (has("upcoming_rituals") || /due|renew|ritual|this week/.test(q)) {
    out.push({ kind: "go", label: "Open Rituals", href: "/rituals" });
  }
  if (may("wards") && (has("weakening_wards") || /warrant|ward|expir|cover/.test(q))) {
    out.push({ kind: "go", label: "Open Wards", href: "/wards" });
    out.push({ kind: "go", label: "Prepare a renewal packet", href: "/dungeon/rites" });
  }
  if (may("curses") && (has("curses") || /recall|curse|hex|unsafe|hazard/.test(q))) {
    out.push({ kind: "go", label: "Open Hexes", href: "/hexes" });
    out.push({ kind: "ask", label: "What should I do about it?", text: "What should I do about the recalled item?" });
  }
  if (out.length === 0) {
    for (const s of SUGGESTED_INTENTS) if (!s.startsWith("I just bought") && s.toLowerCase() !== q) out.push({ kind: "ask", label: s, text: s });
  }

  const seen = new Set<string>();
  return out.filter((p) => !seen.has(p.label) && seen.add(p.label)).slice(0, 5);
}
