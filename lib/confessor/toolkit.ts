import { z } from "zod";
import type { HouseOp } from "@/lib/domain/ops";
import type { AiCategory, HouseSnapshot, Possession, PossessionKind } from "@/lib/domain/types";
import {
  activeFeeders,
  computeRituals,
  daysUntil,
  deriveAlerts,
  expiryStatus,
  feederBadges,
  feederMonthly,
  feederVerdict,
  formatDate,
  formatMoney,
  isVisible,
  lifetimeSpend,
  monthlyDrain,
  monthsWithoutUse,
  usageContext,
  usageState,
  vitality,
  wardStatus,
  BADGE_LABEL,
} from "@/lib/engine";
import { DARK_PATTERNS } from "@/lib/exorcist/patterns";
import { DIFFICULTY_WORD, grimoireFor, searchGrimoire } from "@/lib/grimoire";
import { buildPossession, emptyValues, SUBTYPES } from "@/lib/summon";

/**
 * The Confessor's hands. Every tool reads from the deterministic engine and returns text that is
 * already formatted, so the model never computes or rounds a number. Write tools only return a
 * proposal: the UI shows it and the human confirms before anything is saved.
 */

export const PAGES = {
  house: "/house",
  feeders: "/feeders",
  wards: "/wards",
  hexes: "/hexes",
  evidence: "/evidence",
  rituals: "/rituals",
  graveyard: "/graveyard",
  dungeon: "/dungeon",
  feeding_room: "/dungeon?room=feeding",
  evidence_room: "/dungeon?room=evidence",
  rites: "/dungeon/rites",
  haunts: "/haunts",
  seance: "/seance",
  sanctum: "/sanctum",
  crossing: "/crossing",
  grimoire: "/grimoire",
} as const;
export type PageKey = keyof typeof PAGES;

/** What the button says. Never the internal key. */
const PAGE_LABEL: Record<PageKey, string> = {
  house: "The House",
  feeders: "Feeders",
  wards: "Wards",
  hexes: "Hexes",
  evidence: "Evidence",
  rituals: "Rituals",
  graveyard: "Graveyard",
  dungeon: "The Dungeon",
  feeding_room: "Feeding Room",
  evidence_room: "Evidence Room",
  rites: "Rites board",
  haunts: "Haunts",
  seance: "Séance",
  sanctum: "Sanctum",
  crossing: "Crossing",
  grimoire: "Grimoire",
};
/** A navigate button for a page key. Older answers may still name "curses"; they go to Hexes. */
export function pageNavigation(key: string): Navigation | null {
  const page = (key === "curses" ? "hexes" : key) as PageKey;
  if (!(page in PAGES)) return null;
  return { type: "navigate", label: `Open ${PAGE_LABEL[page]}`, href: PAGES[page] };
}

export interface ToolContext {
  snapshot: HouseSnapshot;
  now: Date;
}

export type Proposal = { type: "proposal"; summary: string; op: HouseOp };
export type Navigation = { type: "navigate"; label: string; href: string };
export type Blocked = { blocked: true; message: string };

/** Untrusted text from the user's own data (names, notes). Trimmed so it cannot smuggle long instructions. */
export const clean = (s: string | undefined, max = 80): string =>
  (s ?? "").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

export function allowed(snapshot: HouseSnapshot, category: AiCategory): boolean {
  const p = snapshot.house.settings.aiPrivacy;
  return p.enabled && p.categories.includes(category);
}

const blocked = (what: string): Blocked => ({
  blocked: true,
  message: `The user has turned off AI access to ${what} in Sanctum > AI Privacy. Say so briefly and point them to Sanctum. Do not guess.`,
});

const categoryOf = (p: Possession): AiCategory =>
  p.kind === "feeder" ? "feeders" : p.kind === "ward" ? "wards" : "licenses";

function describe(p: Possession, s: HouseSnapshot, now: Date) {
  const base = { id: p.id, kind: p.kind, name: clean(p.name), status: p.status };
  switch (p.kind) {
    case "feeder": {
      const v = feederVerdict(p, s, now);
      return {
        ...base,
        cost: `${formatMoney(p.amountMinor, p.currency)} per ${p.cycle}`,
        monthlyCost: formatMoney(feederMonthly(p), p.currency),
        statuses: feederBadges(p, now, usageContext(s)).map((b) => BADGE_LABEL[b]),
        usage: usageState(p, now, usageContext(s)),
        monthsWithoutUse: monthsWithoutUse(p, now),
        lifetimeSpend: formatMoney(lifetimeSpend(p, now), p.currency),
        nextRenewal: p.nextRenewalAt ? formatDate(p.nextRenewalAt) : null,
        verdict: { headline: v.headline, action: v.action, reason: v.reason },
      };
    }
    case "ward": {
      const w = wardStatus(p, now);
      return {
        ...base,
        state: w.label,
        message: w.message,
        expires: formatDate(p.expiresAt),
        provider: clean(p.provider),
        cursed: s.curses.some((c) => c.possessionId === p.id && c.status === "active"),
      };
    }
    default: {
      const e = expiryStatus(p, now);
      return { ...base, expires: p.expiresAt ? formatDate(p.expiresAt) : null, state: e.state, daysLeft: e.daysLeft };
    }
  }
}

export interface ToolDef<I extends z.ZodType = z.ZodType> {
  name: string;
  description: string;
  inputSchema: I;
  /** Which privacy category gates this tool. Several means any one is enough. */
  categories: AiCategory[];
  run: (input: z.infer<I>, ctx: ToolContext) => unknown;
}

const def = <I extends z.ZodType>(d: ToolDef<I>) => d;

const proposeInput = z.object({
  kind: z.enum(["feeder", "ward", "license", "relic"]),
  subtype: z.string().describe("e.g. streaming, software, cloud, electronics, passport, insurance. Use 'other' if unsure."),
  name: z.string().min(1).max(80),
  amount: z.string().optional().describe("Price as typed by the user, e.g. '12.99'. Feeders only."),
  cycle: z.enum(["weekly", "monthly", "quarterly", "yearly"]).optional(),
  startedAt: z.string().optional().describe("YYYY-MM-DD. Defaults to today."),
  nextRenewalAt: z.string().optional().describe("YYYY-MM-DD"),
  expiresAt: z.string().optional().describe("YYYY-MM-DD. Required for licenses."),
  durationMonths: z.string().optional().describe("Warranty length in months. Wards only."),
  brand: z.string().optional(),
  model: z.string().optional(),
  provider: z.string().optional(),
});

export const TOOLS = {
  house_summary: def({
    name: "house_summary",
    description: "Overall state of the House: vitality, monthly drain, counts, and the most urgent alerts.",
    inputSchema: z.object({}),
    categories: ["dungeon"],
    run: (_i, { snapshot: s, now }) => {
      const v = vitality(s, now);
      const drain = monthlyDrain(s);
      const alerts = deriveAlerts(s, now);
      return {
        house: clean(s.house.name),
        vitality: { score: v.score, label: v.label, why: v.penalties.map((p) => `-${p.points} ${p.reason}`) },
        monthlyDrain: formatMoney(drain.totalMinor, drain.currency),
        activeFeeders: activeFeeders(s).length,
        possessions: s.possessions.length,
        topAlerts: alerts.slice(0, 5).map((a) => ({ severity: a.severity, title: clean(a.title, 120), body: clean(a.body, 240) })),
      };
    },
  }),

  monthly_drain: def({
    name: "monthly_drain",
    description: "What is draining money each month, per feeder, with the total.",
    inputSchema: z.object({}),
    categories: ["feeders"],
    run: (_i, { snapshot: s }) => {
      const d = monthlyDrain(s);
      return {
        total: `${formatMoney(d.totalMinor, d.currency)} / month`,
        perYear: formatMoney(d.totalMinor * 12, d.currency),
        feeders: d.lines.map((l) => ({ name: clean(l.feeder.name), monthly: formatMoney(l.monthlyMinor, l.feeder.currency) })),
      };
    },
  }),

  exorcise_candidates: def({
    name: "exorcise_candidates",
    description: "Feeders that could be cancelled, each with a verdict (SAFE TO EXORCISE, INVESTIGATE FIRST, EXORCISE WITH CAUTION) and the reason.",
    inputSchema: z.object({}),
    categories: ["feeders"],
    run: (_i, { snapshot: s, now }) => {
      const items = activeFeeders(s)
        .map((f) => ({ f, v: feederVerdict(f, s, now) }))
        .filter(({ v }) => v.kind !== "keep")
        .map(({ f, v }) => ({
          name: clean(f.name),
          verdict: v.headline,
          action: v.action,
          reason: v.reason,
          savesPerYear: formatMoney(v.savesPerYearMinor, f.currency),
          cancelBefore: v.cancelBefore ?? null,
        }));
      return { count: items.length, items, note: items.length ? undefined : "Every feeder is in use." };
    },
  }),

  upcoming_rituals: def({
    name: "upcoming_rituals",
    description: "Rituals (renewals, expiries, reminders) due within the next N days, plus anything overdue.",
    inputSchema: z.object({ days: z.number().int().min(1).max(365).default(30) }),
    categories: ["feeders", "wards", "licenses"],
    run: ({ days }, { snapshot: s, now }) => {
      const kindsAllowed = new Set<PossessionKind>();
      if (allowed(s, "feeders")) kindsAllowed.add("feeder");
      if (allowed(s, "wards")) kindsAllowed.add("ward");
      if (allowed(s, "licenses")) {
        kindsAllowed.add("license");
        kindsAllowed.add("relic");
      }
      const items = computeRituals(s, now)
        .filter((r) => isVisible(r, now) && daysUntil(r.dueAt, now) <= days)
        .filter((r) => {
          const p = s.possessions.find((x) => x.id === r.possessionId);
          return !p || kindsAllowed.has(p.kind);
        })
        .map((r) => ({ label: clean(r.label, 120), due: formatDate(r.dueAt), inDays: daysUntil(r.dueAt, now), category: r.category }));
      return { windowDays: days, count: items.length, items };
    },
  }),

  weakening_wards: def({
    name: "weakening_wards",
    description: "Warranties and coverage that are weakening or already broken, with days left.",
    inputSchema: z.object({}),
    categories: ["wards"],
    run: (_i, { snapshot: s, now }) => {
      const items = s.possessions
        .filter((p) => p.kind === "ward")
        .map((w) => ({ w, st: wardStatus(w as Extract<Possession, { kind: "ward" }>, now) }))
        .filter(({ st }) => st.state !== "active")
        .map(({ w, st }) => ({ name: clean(w.name), state: st.label, message: st.message, daysLeft: st.daysLeft }));
      return { count: items.length, items };
    },
  }),

  curses: def({
    name: "curses",
    description: "Active hexes: safety recalls matched to owned objects, with hazard and remedy.",
    inputSchema: z.object({}),
    categories: ["curses"],
    run: (_i, { snapshot: s }) => {
      const items = s.curses
        .filter((c) => c.status === "active")
        .map((c) => ({
          object: clean(s.possessions.find((p) => p.id === c.possessionId)?.name),
          recall: `CPSC #${c.recallNumber}`,
          hazard: clean(c.hazard, 300),
          remedy: clean(c.remedy, 300),
          source: c.url,
        }));
      return { count: items.length, items };
    },
  }),

  find_possession: def({
    name: "find_possession",
    description: "Look up one possession by name and get its full status, verdict and dates.",
    inputSchema: z.object({ query: z.string().min(1).max(80) }),
    categories: ["feeders", "wards", "licenses"],
    run: ({ query }, { snapshot: s, now }) => {
      const q = query.toLowerCase();
      const hits = s.possessions
        .filter((p) => allowed(s, categoryOf(p)))
        .filter((p) => [p.name, p.brand, p.model].filter(Boolean).some((f) => String(f).toLowerCase().includes(q)))
        .slice(0, 3)
        .map((p) => describe(p, s, now));
      return hits.length ? { matches: hits } : { matches: [], note: `Nothing in the House matches "${clean(query)}".` };
    },
  }),

  propose_possession: def({
    name: "propose_possession",
    description:
      "Propose adding a possession the user just described (for example 'I just bought a Dell XPS'). This does NOT save anything. The user sees a card and must confirm. Ask for missing essentials (price for a feeder, expiry for a license) before proposing.",
    inputSchema: proposeInput,
    categories: ["feeders", "wards", "licenses"],
    run: (input, { snapshot: s, now }) => {
      const subtypes = SUBTYPES[input.kind].map((x) => x.value);
      const subtype = subtypes.includes(input.subtype) ? input.subtype : "other";
      const values = {
        ...emptyValues(now),
        name: input.name,
        amount: input.amount ?? "",
        cycle: input.cycle ?? "monthly",
        startedAt: input.startedAt ?? emptyValues(now).startedAt,
        startsAt: input.startedAt ?? emptyValues(now).startsAt,
        nextRenewalAt: input.nextRenewalAt ?? "",
        expiresAt: input.expiresAt ?? "",
        durationMonths: input.durationMonths ?? "12",
        brand: input.brand ?? "",
        model: input.model ?? "",
        provider: input.provider ?? "",
      };
      const built = buildPossession(input.kind, subtype, values, s.house.currency);
      if (!built.ok) {
        return { error: "Missing or invalid details. Ask the user for them in plain words.", problems: Object.values(built.errors) };
      }
      const p = built.value;
      const summary =
        p.kind === "feeder"
          ? `${p.name}: ${formatMoney(p.amountMinor, p.currency)} per ${p.cycle}`
          : p.kind === "ward"
            ? `${p.name}: covered until ${formatDate(p.expiresAt)}`
            : `${p.name}${"expiresAt" in p && p.expiresAt ? `: expires ${formatDate(p.expiresAt)}` : ""}`;
      return { type: "proposal", summary, op: { type: "possession.create", input: p } } satisfies Proposal;
    },
  }),

  propose_ritual: def({
    name: "propose_ritual",
    description: "Propose a reminder (ritual) for a possession, N days before its date or on a chosen date. Does NOT save. The user confirms.",
    inputSchema: z.object({
      possessionName: z.string().max(80).optional(),
      daysFromNow: z.number().int().min(0).max(730).optional(),
      date: z.string().optional().describe("YYYY-MM-DD"),
      label: z.string().max(100).optional(),
    }),
    categories: ["feeders", "wards", "licenses"],
    run: (input, { snapshot: s, now }) => {
      const p = input.possessionName
        ? s.possessions.find((x) => x.name.toLowerCase().includes(input.possessionName!.toLowerCase()))
        : undefined;
      let due: Date | null = null;
      if (input.date && /^\d{4}-\d{2}-\d{2}$/.test(input.date)) due = new Date(`${input.date}T09:00:00.000Z`);
      else if (input.daysFromNow !== undefined) due = new Date(now.getTime() + input.daysFromNow * 86_400_000);
      if (!due || Number.isNaN(due.getTime())) return { error: "Ask the user when they want the reminder." };
      const label = clean(input.label || (p ? `Check ${p.name}` : "Reminder"), 100);
      const category = p?.kind === "feeder" ? "money" : p?.kind === "ward" ? "safety" : "compliance";
      return {
        type: "proposal",
        summary: `${label} on ${formatDate(due)}`,
        op: { type: "ritual.create", label, dueAt: due.toISOString(), category, possessionId: p?.id },
      } satisfies Proposal;
    },
  }),

  cancel_guide: def({
    name: "cancel_guide",
    description:
      "How to cancel a subscription with a given vendor, from the Grimoire (an open, public atlas): the cancel page, steps, how hard leaving is (1-5), and tricks on the public record. Use for 'how do I cancel X'.",
    inputSchema: z.object({ vendor: z.string().min(1).max(80) }),
    categories: ["feeders"],
    run: ({ vendor }, { snapshot: s }) => {
      const e = grimoireFor(vendor) ?? searchGrimoire(vendor)[0];
      if (!e) return { found: false, note: `The Grimoire has no page for "${clean(vendor)}" yet. Suggest checking the vendor's account or billing settings.` };
      const owned = s.possessions.find((p) => p.kind === "feeder" && p.status === "active" && grimoireFor(p.name, p.brand)?.id === e.id);
      return {
        found: true,
        vendor: e.name,
        sample: !!e.sample,
        difficulty: `${e.difficulty} of 5 (${DIFFICULTY_WORD[e.difficulty]})`,
        cancelPage: e.cancelUrl,
        steps: e.steps,
        knownTricks: e.darkPatterns.map((k) => DARK_PATTERNS[k].label),
        notes: e.notes ?? null,
        sources: e.sources ?? [],
        inYourHouse: owned ? clean(owned.name) : null,
      };
    },
  }),

  navigate: def({
    name: "navigate",
    description: "Give the user a button that opens a page. Use after answering, to make the next step obvious.",
    inputSchema: z.object({ page: z.enum(Object.keys(PAGES) as [PageKey, ...PageKey[]]) }),
    categories: ["feeders", "wards", "licenses", "curses", "dungeon"],
    run: ({ page }) => pageNavigation(page)!,
  }),
} as const;

export type ToolName = keyof typeof TOOLS;

/** Run a tool by name, enforcing the privacy allowlist. Never throws: a tool error is data for the model. */
export function runTool(name: ToolName, rawInput: unknown, ctx: ToolContext): unknown {
  const tool = TOOLS[name];
  if (!tool) return { error: `Unknown tool ${String(name)}.` };
  if (!ctx.snapshot.house.settings.aiPrivacy.enabled) return blocked("the House");
  if (!tool.categories.some((c) => allowed(ctx.snapshot, c))) return blocked(tool.categories.join(" or "));
  const parsed = tool.inputSchema.safeParse(rawInput ?? {});
  if (!parsed.success) return { error: "Invalid input.", issues: parsed.error.issues.map((i) => i.message) };
  try {
    return (tool.run as (i: unknown, c: ToolContext) => unknown)(parsed.data, ctx);
  } catch {
    return { error: "That lookup failed." };
  }
}
