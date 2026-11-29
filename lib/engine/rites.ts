import type { HouseSnapshot, Rite, RiteStatus } from "@/lib/domain/types";
import { isWard } from "@/lib/domain/types";
import { activeFeeders } from "./feeders";
import { formatMoney } from "./money";
import { feederVerdict } from "./verdict";
import { wardStatus } from "./wards";

/** A rite the engine wants a human to look at. Persisted by the repo with status "todo". */
export type RiteProposal = Omit<Rite, "status" | "createdAt">;

/** Propose rites. Agents propose and prepare. Only a human completes high-risk rites. */
export function proposeRites(s: HouseSnapshot, now: Date): RiteProposal[] {
  const out: RiteProposal[] = [];

  for (const f of activeFeeders(s)) {
    const v = feederVerdict(f, s, now);
    if (v.kind === "safe_to_exorcise") {
      out.push({
        id: `rite:exorcise:${f.id}`,
        houseId: s.house.id,
        type: "exorcise",
        possessionId: f.id,
        title: `Exorcise ${f.name}`,
        verdict: `VERDICT: ${v.headline}`,
        detail: `${v.action} Saves ${formatMoney(v.savesPerYearMinor, f.currency)} a year.`,
        risk: "high",
      });
    }
  }

  for (const w of s.possessions.filter(isWard)) {
    if (wardStatus(w, now).state === "weakening") {
      out.push({
        id: `rite:renew_prep:${w.id}`,
        houseId: s.house.id,
        type: "renew_prep",
        possessionId: w.id,
        title: `Prepare coverage packet for ${w.name}`,
        verdict: "VERDICT: ACT BEFORE THE WARD FALLS",
        detail: "Assemble receipt, serial and provider contact so a claim or renewal can start immediately.",
        risk: "low",
      });
    }
  }

  for (const c of s.curses.filter((c) => c.status === "active")) {
    const owner = s.possessions.find((p) => p.id === c.possessionId);
    out.push({
      id: `rite:claim_prep:${c.id}`,
      houseId: s.house.id,
      type: "claim_prep",
      possessionId: c.possessionId,
      title: `Prepare recall remedy for ${owner?.name ?? c.title}`,
      verdict: "VERDICT: STOP USING THIS OBJECT",
      detail: c.remedy ?? "Follow the manufacturer's recall instructions.",
      risk: "high",
    });
  }

  return out;
}

/** Proposals that are not already on the board (by deterministic id), so re-scans never duplicate. */
export function newProposals(s: HouseSnapshot, now: Date): RiteProposal[] {
  const known = new Set(s.rites.map((r) => r.id));
  return proposeRites(s, now).filter((p) => !known.has(p.id));
}

/**
 * Human-gated state machine.
 *   todo -> doing (approve) | rejected
 *   doing -> review (prepared) | rejected
 *   review -> done (execute, human only)
 */
const TRANSITIONS: Record<RiteStatus, RiteStatus[]> = {
  todo: ["doing", "rejected"],
  doing: ["review", "rejected"],
  review: ["done", "doing", "rejected"],
  done: [],
  rejected: ["todo"],
};

export type TransitionResult = { ok: true } | { ok: false; reason: string };

export function canTransition(rite: Rite, to: RiteStatus, actor: "human" | "agent"): TransitionResult {
  if (!TRANSITIONS[rite.status].includes(to)) {
    return { ok: false, reason: `A rite cannot move from ${rite.status} to ${to}.` };
  }
  if (rite.risk === "high" && actor !== "human" && (to === "doing" || to === "done")) {
    return { ok: false, reason: "High-risk rites need a human to approve and execute them." };
  }
  if (to === "done" && !rite.approvedAt) {
    return { ok: false, reason: "This rite was never approved." };
  }
  if (to === "done" && rite.inbox && !rite.inbox.answer) {
    return { ok: false, reason: "The agent is waiting for your answer before this can finish." };
  }
  return { ok: true };
}
