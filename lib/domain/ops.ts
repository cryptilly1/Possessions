import type {
  AlertState,
  Claim,
  Curse,
  Evidence,
  Haunt,
  House,
  HouseSnapshot,
  Possession,
  RiteStatus,
  RitualCategory,
  Ritual,
  Rite,
} from "./types";
import type { RiteProposal } from "@/lib/engine/rites";
import { canTransition, newProposals } from "@/lib/engine/rites";
import { tidyCurses } from "@/lib/curses/notice";
import { feederMonthly } from "@/lib/engine/feeders";
import { formatMoney } from "@/lib/engine/money";
import { addDays } from "@/lib/engine/time";
import { entitlementsOf, importsThisMonth, upgradeHint } from "@/lib/engine/plans";

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

/** What the UI supplies to create a possession. The repo fills identity and defaults. */
export type NewPossession = DistributiveOmit<Possession, "id" | "houseId" | "createdAt" | "evidenceIds" | "status"> & {
  evidenceIds?: string[];
  status?: Possession["status"];
};

export type PossessionPatch = Possession extends infer U
  ? U extends unknown
    ? Partial<Omit<U, "id" | "houseId" | "kind">>
    : never
  : never;

/**
 * Every change to a House is one of these operations. They are plain data, so the same
 * operation can be applied by the session store, the Supabase repo, or proposed by the Confessor
 * and applied only after a human confirms.
 */
/** Everything a delete takes with it, kept so the delete can be undone. */
export interface RemovedPossession {
  possession: Possession;
  rituals: Ritual[];
  curses: Curse[];
  rites: Rite[];
  evidenceIds: string[];
}

/** What a delete would remove, read before deleting. */
export function captureRemoval(s: HouseSnapshot, id: string): RemovedPossession | null {
  const possession = s.possessions.find((p) => p.id === id);
  if (!possession) return null;
  return {
    possession,
    rituals: s.rituals.filter((r) => r.possessionId === id),
    curses: s.curses.filter((c) => c.possessionId === id),
    rites: s.rites.filter((r) => r.possessionId === id),
    evidenceIds: s.evidence.filter((e) => e.possessionId === id).map((e) => e.id),
  };
}

export type HouseOp =
  | { type: "possession.create"; input: NewPossession; fromHauntId?: string }
  | { type: "possession.update"; id: string; patch: PossessionPatch }
  | { type: "possession.delete"; id: string }
  /** Undo a delete: put back the possession and what was removed with it, exactly as it was. */
  | { type: "possession.restore"; removed: RemovedPossession }
  | { type: "evidence.add"; evidence: Omit<Evidence, "id" | "houseId" | "uploadedAt"> & { id?: string } }
  | { type: "evidence.link"; evidenceId: string; possessionId: string }
  /**
   * The user tells the House whether they use a feeder. "used" resets the clock. "unused" is a confirmation
   * that lets the House call it dormant even though it cannot see every place the service is used.
   */
  | { type: "usage.report"; id: string; answer: "used" | "unused" }
  | { type: "evidence.delete"; id: string }
  | {
      type: "ritual.setState";
      ritualId: string;
      status: "pending" | "done" | "snoozed";
      snoozedUntil?: string;
      /** Needed the first time a derived ritual is touched so it can be stored. */
      seed?: { label: string; dueAt: string; category: RitualCategory; possessionId?: string };
    }
  | { type: "ritual.create"; label: string; dueAt: string; category: RitualCategory; possessionId?: string }
  | { type: "haunt.add"; haunts: Omit<Haunt, "id" | "houseId" | "status" | "detectedAt">[] }
  | { type: "haunt.resolve"; id: string; decision: "approved" | "dismissed" }
  | { type: "curse.upsert"; curses: Omit<Curse, "houseId">[] }
  | { type: "curse.setStatus"; id: string; status: Curse["status"] }
  | { type: "rite.propose"; proposals: RiteProposal[] }
  | { type: "rite.transition"; id: string; to: RiteStatus; actor: "human" | "agent" }
  | { type: "rite.ask"; id: string; question: string; options?: string[] }
  | { type: "rite.answer"; id: string; answer: string }
  /**
   * Move a claim along: filed with the provider, then paid (with what came back) or denied.
   * Paid and denied are final. `liftCurse` resolves the recall on that possession once its remedy arrived.
   */
  | {
      type: "claim.update";
      riteId: string;
      kind?: Claim["kind"];
      status: Claim["status"];
      reference?: string;
      outcome?: NonNullable<Claim["outcome"]>;
      amountMinor?: number;
      currency?: string;
      note?: string;
      liftCurse?: boolean;
    }
  | { type: "alert.setState"; alertId: string; state: AlertState["state"] | "clear"; until?: string }
  | { type: "house.update"; patch: Partial<Omit<House, "id" | "createdAt">> }
  | { type: "activity.log"; kind: string; text: string; possessionId?: string }
  /** Delete every possession, document and record, but keep the House and its settings. */
  | { type: "house.clear" }
  /** Retention cleanup: drop finished or dismissed records and old activity. */
  | { type: "house.cleanup"; olderThanDays: number }
  | { type: "intel.sync" };

export type DomainEvent =
  | { type: "exorcism.completed"; possessionId: string; name: string; recoveredMinor: number; currency: string }
  | { type: "possession.created"; possessionId: string; name: string }
  | { type: "evidence.uploaded"; evidenceId: string; possessionId?: string }
  | { type: "rite.proposed"; riteId: string }
  | { type: "claim.paid"; riteId: string; possessionId?: string; name: string; outcome: NonNullable<Claim["outcome"]>; amountMinor: number; currency: string };

export type OpResult =
  | { ok: true; snapshot: HouseSnapshot; events: DomainEvent[] }
  | { ok: false; error: string };

export interface OpContext {
  now: Date;
  newId: (prefix: string) => string;
}

export const defaultContext = (): OpContext => ({
  now: new Date(),
  newId: (prefix) => `${prefix}_${crypto.randomUUID().slice(0, 12)}`,
});

const fail = (error: string): OpResult => ({ ok: false, error });

function log(s: HouseSnapshot, ctx: OpContext, kind: string, text: string, possessionId?: string): HouseSnapshot["activity"] {
  return [
    { id: ctx.newId("act"), houseId: s.house.id, at: ctx.now.toISOString(), kind, text, possessionId },
    ...s.activity,
  ].slice(0, 200);
}

/** Pure reducer: (snapshot, op) -> new snapshot. Never mutates its input. */
export function applyOp(s: HouseSnapshot, op: HouseOp, ctx: OpContext = defaultContext()): OpResult {
  const now = ctx.now.toISOString();
  const events: DomainEvent[] = [];
  const done = (snapshot: HouseSnapshot): OpResult => ({ ok: true, snapshot, events });

  switch (op.type) {
    case "possession.create": {
      const p = {
        status: "active",
        ...op.input,
        id: ctx.newId(op.input.kind),
        houseId: s.house.id,
        createdAt: now,
        evidenceIds: op.input.evidenceIds ?? [],
      } as Possession;
      if (p.kind === "feeder" && p.priceHistory.length === 0) {
        p.priceHistory = [{ at: p.startedAt, amountMinor: p.amountMinor }];
      }
      events.push({ type: "possession.created", possessionId: p.id, name: p.name });
      let haunts = s.haunts;
      if (op.fromHauntId) haunts = haunts.map((h) => (h.id === op.fromHauntId ? { ...h, status: "approved" } : h));
      return done({
        ...s,
        possessions: [p, ...s.possessions],
        haunts,
        house: { ...s.house, crossing: { ...s.house.crossing, firstSummon: true } },
        activity: log(s, ctx, "summon", `${p.name} was summoned into the House.`, p.id),
      });
    }

    case "possession.update": {
      const existing = s.possessions.find((p) => p.id === op.id);
      if (!existing) return fail("That possession no longer exists.");
      let next = { ...existing, ...op.patch } as Possession;
      // A price change on a feeder becomes a recorded mutation, not a silent overwrite.
      if (existing.kind === "feeder" && next.kind === "feeder" && next.amountMinor !== existing.amountMinor) {
        const history = existing.priceHistory.length
          ? existing.priceHistory
          : [{ at: existing.startedAt, amountMinor: existing.amountMinor }];
        next = { ...next, priceHistory: [...history, { at: now, amountMinor: next.amountMinor }] };
      }
      const grew = existing.kind === "feeder" && next.kind === "feeder" && next.amountMinor > existing.amountMinor;
      return done({
        ...s,
        possessions: s.possessions.map((p) => (p.id === op.id ? next : p)),
        activity: grew
          ? log(
              s,
              ctx,
              "mutation",
              `${next.name} grew from ${formatMoney((existing as { amountMinor: number }).amountMinor, (next as { currency: string }).currency)} to ${formatMoney((next as { amountMinor: number }).amountMinor, (next as { currency: string }).currency)}.`,
              next.id,
            )
          : s.activity,
      });
    }

    case "possession.delete": {
      if (!s.possessions.some((p) => p.id === op.id)) return fail("That possession no longer exists.");
      return done({
        ...s,
        possessions: s.possessions.filter((p) => p.id !== op.id),
        rituals: s.rituals.filter((r) => r.possessionId !== op.id),
        curses: s.curses.filter((c) => c.possessionId !== op.id),
        rites: s.rites.filter((r) => r.possessionId !== op.id),
        evidence: s.evidence.map((e) => (e.possessionId === op.id ? { ...e, possessionId: undefined } : e)),
      });
    }

    case "possession.restore": {
      const r = op.removed;
      if (r.possession.houseId !== s.house.id) return fail("That belongs to another House.");
      if (s.possessions.some((p) => p.id === r.possession.id)) return fail("It is already back.");
      const keep = <T extends { id: string }>(list: T[], back: T[]) => [...back.filter((b) => !list.some((x) => x.id === b.id)), ...list];
      return done({
        ...s,
        possessions: keep(s.possessions, [r.possession]),
        rituals: keep(s.rituals, r.rituals),
        curses: keep(s.curses, r.curses),
        rites: keep(s.rites, r.rites),
        evidence: s.evidence.map((e) => (r.evidenceIds.includes(e.id) && !e.possessionId ? { ...e, possessionId: r.possession.id } : e)),
      });
    }

    case "evidence.add": {
      const limit = entitlementsOf(s).documentLimit;
      if (s.evidence.length >= limit) {
        return fail(`Your plan keeps up to ${limit.toLocaleString("en-US")} documents.${upgradeHint(s)}`);
      }
      const id = op.evidence.id ?? ctx.newId("ev");
      const ev: Evidence = { ...op.evidence, id, houseId: s.house.id, uploadedAt: now };
      events.push({ type: "evidence.uploaded", evidenceId: id, possessionId: ev.possessionId });
      return done({
        ...s,
        evidence: [ev, ...s.evidence],
        possessions: ev.possessionId
          ? s.possessions.map((p) => (p.id === ev.possessionId ? { ...p, evidenceIds: [...p.evidenceIds, id] } : p))
          : s.possessions,
        activity: log(s, ctx, "evidence", `Evidence found: ${ev.title}.`, ev.possessionId),
      });
    }

    case "evidence.link": {
      if (!s.evidence.some((e) => e.id === op.evidenceId)) return fail("That evidence no longer exists.");
      if (!s.possessions.some((p) => p.id === op.possessionId)) return fail("That possession no longer exists.");
      return done({
        ...s,
        evidence: s.evidence.map((e) => (e.id === op.evidenceId ? { ...e, possessionId: op.possessionId } : e)),
        possessions: s.possessions.map((p) =>
          p.id === op.possessionId && !p.evidenceIds.includes(op.evidenceId)
            ? { ...p, evidenceIds: [...p.evidenceIds, op.evidenceId] }
            : p,
        ),
      });
    }

    case "usage.report": {
      const target = s.possessions.find((p) => p.id === op.id);
      if (target?.kind !== "feeder") return fail("Only a feeder has usage to report.");
      const next =
        op.answer === "used"
          ? { ...target, lastUsedAt: now, lastUsedSource: "manual" as const, usageAttestedAt: undefined }
          : { ...target, usageAttestedAt: now };
      return done({
        ...s,
        possessions: s.possessions.map((p) => (p.id === op.id ? next : p)),
        activity: log(
          s,
          ctx,
          "usage",
          op.answer === "used" ? `You confirmed you still use ${target.name}.` : `You confirmed you have not used ${target.name} lately.`,
          target.id,
        ),
      });
    }

    case "evidence.delete": {
      if (!s.evidence.some((e) => e.id === op.id)) return fail("That evidence no longer exists.");
      return done({
        ...s,
        evidence: s.evidence.filter((e) => e.id !== op.id),
        possessions: s.possessions.map((p) => (p.evidenceIds.includes(op.id) ? { ...p, evidenceIds: p.evidenceIds.filter((x) => x !== op.id) } : p)),
      });
    }

    case "ritual.setState": {
      const existing = s.rituals.find((r) => r.id === op.ritualId);
      if (existing) {
        return done({
          ...s,
          rituals: s.rituals.map((r) =>
            r.id === op.ritualId ? { ...r, status: op.status, snoozedUntil: op.snoozedUntil } : r,
          ),
        });
      }
      if (!op.seed) return fail("That ritual is unknown.");
      return done({
        ...s,
        rituals: [
          {
            id: op.ritualId,
            houseId: s.house.id,
            ...op.seed,
            status: op.status,
            snoozedUntil: op.snoozedUntil,
            origin: op.ritualId.startsWith("derived:") ? "derived" : "user",
          },
          ...s.rituals,
        ],
      });
    }

    case "ritual.create":
      return done({
        ...s,
        rituals: [
          {
            id: ctx.newId("ritual"),
            houseId: s.house.id,
            label: op.label,
            dueAt: op.dueAt,
            category: op.category,
            possessionId: op.possessionId,
            status: "pending",
            origin: "user",
          },
          ...s.rituals,
        ],
      });

    case "haunt.add": {
      const quota = entitlementsOf(s).importQuota;
      const used = importsThisMonth(s, ctx.now);
      const isImport = op.haunts.some((h) => h.source === "import" || h.source === "seance");
      if (isImport && used + op.haunts.length > quota) {
        const left = Math.max(0, quota - used);
        return fail(`Your plan allows ${quota} imports a month and ${left} ${left === 1 ? "is" : "are"} left.${upgradeHint(s)}`);
      }
      return done({
        ...s,
        haunts: [
          ...op.haunts.map((h) => ({ ...h, id: ctx.newId("haunt"), houseId: s.house.id, status: "pending" as const, detectedAt: now })),
          ...s.haunts,
        ],
      });
    }

    case "haunt.resolve": {
      const h = s.haunts.find((x) => x.id === op.id);
      if (!h) return fail("That haunt has vanished.");
      return done({
        ...s,
        haunts: s.haunts.map((x) => (x.id === op.id ? { ...x, status: op.decision } : x)),
        activity: log(s, ctx, "haunt", `${h.title} was ${op.decision === "approved" ? "welcomed" : "banished"}.`),
      });
    }

    case "curse.upsert": {
      const existingIds = new Set(s.curses.map((c) => c.id));
      const offered = op.curses.filter((c) => !existingIds.has(c.id)).map((c) => ({ ...c, houseId: s.house.id }));
      // One notice, one hex. This also merges duplicates saved before that rule, so a scan tidies the House.
      const curses = tidyCurses([...offered, ...s.curses]);
      const kept = new Set(curses.map((c) => c.id));
      const added = offered.filter((c) => kept.has(c.id));
      return done({
        ...s,
        curses,
        activity: added.length
          ? [...added.map((c) => ({ id: ctx.newId("act"), houseId: s.house.id, at: now, kind: "curse", text: `A hex was matched: ${c.title}.`, possessionId: c.possessionId })), ...s.activity]
          : s.activity,
      });
    }

    case "curse.setStatus":
      if (!s.curses.some((c) => c.id === op.id)) return fail("That hex is gone.");
      return done({ ...s, curses: s.curses.map((c) => (c.id === op.id ? { ...c, status: op.status } : c)) });

    case "rite.propose": {
      const known = new Set(s.rites.map((r) => r.id));
      const fresh = op.proposals.filter((p) => !known.has(p.id));
      for (const p of fresh) events.push({ type: "rite.proposed", riteId: p.id });
      return done({
        ...s,
        rites: [...fresh.map((p) => ({ ...p, status: "todo" as const, createdAt: now })), ...s.rites],
      });
    }

    case "rite.transition": {
      const rite = s.rites.find((r) => r.id === op.id);
      if (!rite) return fail("That rite is no longer on the board.");
      // Approving stamps approvedAt first so the gate check below sees it.
      const staged = op.to === "doing" && !rite.approvedAt ? { ...rite, approvedAt: now } : rite;
      const gate = canTransition(op.to === "done" ? rite : staged, op.to, op.actor);
      if (!gate.ok) return fail(gate.reason);
      const next = {
        ...staged,
        status: op.to,
        executedAt: op.to === "done" ? now : staged.executedAt,
      };
      let possessions = s.possessions;
      let activity = s.activity;
      if (op.to === "done" && rite.type === "exorcise" && rite.possessionId) {
        const target = s.possessions.find((p) => p.id === rite.possessionId);
        if (target?.kind === "feeder" && target.status === "active") {
          const recoveredMinor = feederMonthly(target) * 12;
          possessions = s.possessions.map((p) =>
            p.id === target.id ? { ...target, status: "defeated" as const, defeatedAt: now, recoveredMinor } : p,
          );
          events.push({ type: "exorcism.completed", possessionId: target.id, name: target.name, recoveredMinor, currency: target.currency });
          activity = log(s, ctx, "exorcism", `${target.name} was exorcised. ${formatMoney(recoveredMinor, target.currency)} a year recovered.`, target.id);
        }
      }
      if (op.to === "rejected") activity = log(s, ctx, "rite", `Rite rejected: ${rite.title}.`, rite.possessionId);
      return done({ ...s, rites: s.rites.map((r) => (r.id === op.id ? next : r)), possessions, activity });
    }

    case "rite.ask":
      if (!s.rites.some((r) => r.id === op.id)) return fail("That rite is no longer on the board.");
      return done({
        ...s,
        rites: s.rites.map((r) => (r.id === op.id ? { ...r, inbox: { question: op.question, options: op.options } } : r)),
      });

    case "rite.answer": {
      const rite = s.rites.find((r) => r.id === op.id);
      if (!rite?.inbox) return fail("This rite is not waiting for an answer.");
      return done({
        ...s,
        rites: s.rites.map((r) => (r.id === op.id ? { ...r, inbox: { ...r.inbox!, answer: op.answer } } : r)),
      });
    }

    case "claim.update": {
      const rite = s.rites.find((r) => r.id === op.riteId);
      if (!rite) return fail("That rite is no longer on the board.");
      if (rite.type !== "claim_prep" && rite.type !== "renew_prep") return fail("Only a claim or coverage rite can carry a claim.");
      const target = s.possessions.find((p) => p.id === rite.possessionId);
      const name = target?.name ?? rite.title;
      const current: Claim = rite.claim ?? {
        kind: op.kind ?? (s.curses.some((c) => c.possessionId === rite.possessionId && c.status === "active") ? "recall" : "warranty"),
        status: "drafting",
      };
      const NEXT: Record<Claim["status"], Claim["status"][]> = { drafting: ["drafting", "filed", "paid", "denied"], filed: ["filed", "paid", "denied"], paid: [], denied: [] };
      if (!NEXT[current.status].includes(op.status)) return fail(`This claim is already ${current.status}. Start a new one for a new problem.`);
      const reference = op.reference?.replace(/\s+/g, " ").trim().slice(0, 60) || current.reference;
      const note = op.note?.replace(/\s+/g, " ").trim().slice(0, 300) || current.note;
      let next: Claim = { ...current, status: op.status, reference, note };
      let text = "";
      if (op.status === "filed") {
        next = { ...next, filedAt: current.filedAt ?? now };
        text = `Claim filed for ${name}${reference ? ` (case ${reference})` : ""}.`;
      }
      if (op.status === "paid") {
        if (!op.outcome) return fail("Say what came back: a refund, a replacement, a repair or a credit.");
        if (op.amountMinor === undefined || !Number.isInteger(op.amountMinor) || op.amountMinor < 0) return fail("Enter what it was worth. A free replacement is worth what it would have cost.");
        const currency = op.currency ?? (target && "currency" in target && target.currency ? target.currency : s.house.currency);
        next = { ...next, filedAt: current.filedAt ?? now, paidAt: now, outcome: op.outcome, amountMinor: op.amountMinor, currency };
        const what = { refund: "a refund of", replacement: "a replacement worth", repair: "a repair worth", credit: "a credit of" }[op.outcome];
        text = `The claim on ${name} paid out: ${what} ${formatMoney(op.amountMinor, currency)}.`;
        events.push({ type: "claim.paid", riteId: rite.id, possessionId: rite.possessionId, name, outcome: op.outcome, amountMinor: op.amountMinor, currency });
      }
      if (op.status === "denied") text = `The claim on ${name} was denied.`;
      let activity = text ? log(s, ctx, "claim", text, rite.possessionId) : s.activity;
      let curses = s.curses;
      if (op.status === "paid" && op.liftCurse && rite.possessionId) {
        const lifted = s.curses.filter((c) => c.possessionId === rite.possessionId && c.status === "active");
        if (lifted.length) {
          curses = s.curses.map((c) => (lifted.includes(c) ? { ...c, status: "resolved" as const } : c));
          activity = log({ ...s, activity }, ctx, "curse", `The hex on ${name} was lifted. The remedy arrived.`, rite.possessionId);
        }
      }
      return done({ ...s, rites: s.rites.map((r) => (r.id === rite.id ? { ...r, claim: next } : r)), curses, activity });
    }

    case "alert.setState": {
      const states = { ...s.house.alertStates };
      if (op.state === "clear") delete states[op.alertId];
      else states[op.alertId] = { state: op.state, until: op.until };
      return done({ ...s, house: { ...s.house, alertStates: states } });
    }

    case "house.update":
      return done({ ...s, house: { ...s.house, ...op.patch } });

    case "activity.log":
      return done({ ...s, activity: log(s, ctx, op.kind, op.text, op.possessionId) });

    case "house.clear":
      return done({
        ...s,
        possessions: [],
        evidence: [],
        rituals: [],
        curses: [],
        haunts: [],
        rites: [],
        activity: [],
        house: { ...s.house, alertStates: {}, crossing: { ...s.house.crossing, firstSummon: false } },
      });

    case "house.cleanup": {
      const cutoff = ctx.now.getTime() - Math.max(1, op.olderThanDays) * 86_400_000;
      const old = (iso: string) => new Date(iso).getTime() < cutoff;
      return done({
        ...s,
        haunts: s.haunts.filter((h) => h.status === "pending" || !old(h.detectedAt)),
        curses: s.curses.filter((c) => c.status === "active" || !old(c.matchedAt)),
        rites: s.rites.filter((r) => !((r.status === "done" || r.status === "rejected") && old(r.executedAt ?? r.createdAt))),
        rituals: s.rituals.filter((r) => !(r.status === "done" && old(r.dueAt))),
        activity: s.activity.filter((a) => !old(a.at)),
      });
    }

    case "intel.sync": {
      const proposals = newProposals(s, ctx.now);
      if (!proposals.length) return done(s);
      return applyOp(s, { type: "rite.propose", proposals }, ctx);
    }
  }
}

/** Helper used by snooze UIs. */
export const snoozeUntil = (now: Date, days: number) => addDays(now, days).toISOString();
