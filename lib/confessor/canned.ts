import type { HouseSnapshot } from "@/lib/domain/types";
import { runTool, type Navigation, type Proposal, type ToolName } from "./toolkit";

/**
 * Deterministic Confessor. Used when the model is unavailable, rate limited, or in tests, so the
 * demo spine never fails on stage. It answers from the same toolkit the live model uses, so the
 * numbers are identical either way.
 */
export type Intent = "cancel_guide" | "bought" | "curses" | "exorcise" | "rituals" | "wards" | "drain" | "summary" | "help";

export interface CannedReply {
  intent: Intent;
  text: string;
  proposal?: Proposal;
  navigate?: Navigation[];
}

export function matchIntent(input: string): Intent {
  const t = input.toLowerCase();
  const isQuestion = /\?\s*$/.test(t) || /^(what|which|how|where|when|why|do|did|does|have|has|is|are|can|could|should)\b/.test(t);
  if (cancelTarget(input)) return "cancel_guide";
  if (!isQuestion && /\bi('ve| have)?\s*(just\s+)?(bought|purchased|got|picked up|signed up for|subscribed to)\b/.test(t)) return "bought";
  if (/\b(curse|recall|unsafe|dangerous|fire hazard)/.test(t)) return "curses";
  if (/\b(exorcis|cancel|waste|dormant|unused|not using|worth keeping|get rid)/.test(t)) return "exorcise";
  if (/\b(drain|draining|spend|spending|paying|costing|cost me|per month|a month|monthly)\b/.test(t) && !/ritual|renew/.test(t)) return "drain";
  if (/\b(ritual|renew|renewal|coming up|due|next \d+ days|reminder)/.test(t)) return "rituals";
  if (/\b(ward|warrant|coverage|covered|protect|weaken|expire)/.test(t)) return "wards";
  if (/\b(subscriptions?)\b/.test(t)) return "drain";
  if (/\b(summary|summari[sz]e|overview|how am i|status|house)\b/.test(t)) return "summary";
  return "help";
}

/** "How do I cancel Spotify?" → "Spotify". Only questions about how to leave, never "cancel Adobe for me". */
export function cancelTarget(input: string): string | null {
  const m = /\bhow\s+(?:do|can|would|should)\s+i\s+(?:cancel|leave|quit|end|stop|unsubscribe(?:\s+from)?|get\s+out\s+of)\s+(?:my\s+|the\s+)?(.+?)(?:\s+(?:subscription|membership|plan|account))?\s*[?.!]*$/i.exec(input.trim());
  const target = m?.[1]?.trim();
  return target && target.length <= 60 ? target : null;
}

const money = (v: unknown) => String(v);

function daysFrom(input: string): number {
  const m = input.match(/(\d{1,3})\s*days?/i);
  if (m) return Math.min(365, Math.max(1, Number(m[1])));
  if (/week/i.test(input)) return 7;
  return 30;
}

/** Pulls "a Dell XPS for $1,299" or "Hulu for 8.99 a month" out of a sentence. Returns null if it cannot. */
export function parsePurchase(input: string): { name: string; amount?: string; recurring: boolean } | null {
  const m = input.match(/\b(?:bought|purchased|got|picked up|signed up for|subscribed to)\s+(?:a|an|the|some|my)?\s*(.+?)(?:\s+(?:for|at|costing)\s+\$?\s*([\d,]+(?:\.\d{1,2})?))?(?:\s*(?:\/|a |per )\s*(month|mo|year|yr|week))?[.!?]*$/i);
  if (!m) return null;
  const name = m[1].replace(/\s+(?:subscription|plan)$/i, "").replace(/\s+(?:today|yesterday|this week)$/i, "").trim();
  if (!name || name.length > 80 || /^(something|anything|stuff|things?|it|new stuff|a thing)$/i.test(name)) return null;
  const recurring = Boolean(m[3]) || /subscri|plan|membership|premium|plus|monthly|per month|a month/i.test(input);
  return { name: name.replace(/^\w/, (c) => c.toUpperCase()), amount: m[2]?.replace(/,/g, ""), recurring };
}

export function cannedReply(input: string, snapshot: HouseSnapshot, now: Date): CannedReply {
  const ctx = { snapshot, now };
  const intent = matchIntent(input);
  const run = (name: ToolName, args: unknown = {}) => runTool(name, args, ctx) as Record<string, unknown> & { blocked?: boolean; message?: string };
  const go = (page: string, label: string): Navigation => ({ type: "navigate", label, href: page });

  const gate = (r: { blocked?: boolean }) =>
    r.blocked ? { intent, text: "That part of the House is closed to me. You switched it off in Sanctum, under AI Privacy.", navigate: [go("/sanctum", "Open Sanctum")] } : null;

  switch (intent) {
    case "cancel_guide": {
      const vendor = cancelTarget(input) ?? input;
      const r = run("cancel_guide", { vendor });
      const g = gate(r);
      if (g) return g;
      const grimoire = go(`/grimoire?q=${encodeURIComponent(vendor)}`, "Open the Grimoire");
      if (!r.found) return { intent, text: String(r.note), navigate: [grimoire] };
      const steps = (r.steps as string[]).map((step, i) => `${i + 1}. ${step}`).join("\n");
      const tricks = (r.knownTricks as string[]).length ? `\n\nOn the public record: ${(r.knownTricks as string[]).join(", ")}.` : "";
      const notes = r.notes ? `\n\n${r.notes}` : "";
      const owned = r.inYourHouse ? `\n\n${r.inYourHouse} lives in your House. The Exorcist can walk this for you, from its details.` : "";
      return { intent, text: `Leaving ${r.vendor}: ${r.difficulty}.\n\n${steps}${tricks}${notes}${owned}`, navigate: [grimoire] };
    }
    case "drain": {
      const r = run("monthly_drain");
      const g = gate(r);
      if (g) return g;
      const feeders = r.feeders as { name: string; monthly: string }[];
      const lines = feeders.map((f) => `${f.name}  ${f.monthly}`).join("\n");
      return {
        intent,
        text: `Your feeders drink ${r.total}, which is ${r.perYear} a year.\n\n${lines}`,
        navigate: [go("/dungeon?room=feeding", "Open the Feeding Room")],
      };
    }
    case "exorcise": {
      const r = run("exorcise_candidates");
      const g = gate(r);
      if (g) return g;
      const items = r.items as { name: string; verdict: string; action: string; reason: string; savesPerYear: string }[];
      if (!items.length) return { intent, text: "Nothing needs exorcising. Every feeder is earning its keep.", navigate: [go("/feeders", "See feeders")] };
      const body = items.map((i) => `${i.name}: ${i.verdict}. ${i.reason} ${i.action} (saves ${i.savesPerYear} a year)`).join("\n\n");
      return { intent, text: body, navigate: [go("/dungeon/rites", "Review the rites"), go("/dungeon?room=feeding", "Open the Feeding Room")] };
    }
    case "rituals": {
      const days = daysFrom(input);
      const r = run("upcoming_rituals", { days });
      const g = gate(r);
      if (g) return g;
      const items = r.items as { label: string; due: string; inDays: number }[];
      if (!items.length) return { intent, text: `No rituals in the next ${days} days. The House is calm.`, navigate: [go("/rituals", "Open Rituals")] };
      return {
        intent,
        text: `${items.length} ritual${items.length === 1 ? "" : "s"} in the next ${days} days:\n\n${items.map((i) => `${i.label}, ${i.due} (${i.inDays <= 0 ? "now" : `in ${i.inDays} days`})`).join("\n")}`,
        navigate: [go("/rituals", "Open Rituals")],
      };
    }
    case "wards": {
      const r = run("weakening_wards");
      const g = gate(r);
      if (g) return g;
      const items = r.items as { name: string; state: string; message: string }[];
      if (!items.length) return { intent, text: "Every ward is holding.", navigate: [go("/wards", "See wards")] };
      return {
        intent,
        text: items.map((i) => `${i.name}: ${i.state}. ${i.message}`).join("\n\n"),
        navigate: [go("/wards", "Open Wards"), go("/dungeon?room=evidence", "Open the Evidence Room")],
      };
    }
    case "curses": {
      const r = run("curses");
      const g = gate(r);
      if (g) return g;
      const items = r.items as { object: string; recall: string; hazard: string; remedy: string }[];
      if (!items.length) return { intent, text: "No curses. Nothing you own matches a recall.", navigate: [go("/curses", "Open Curses")] };
      return {
        intent,
        text: items.map((i) => `${i.object} is cursed. ${i.hazard}${i.remedy ? ` What to do: ${i.remedy}` : ""} (${i.recall})`).join("\n\n"),
        navigate: [go("/curses", "Open Curses")],
      };
    }
    case "summary": {
      const r = run("house_summary");
      const g = gate(r);
      if (g) return g;
      const v = r.vitality as { score: number; label: string; why: string[] };
      const alerts = r.topAlerts as { title: string }[];
      return {
        intent,
        text: `${v.label}. Vitality ${v.score} of 100. Monthly drain ${money(r.monthlyDrain)}.${alerts.length ? `\n\nWhat moves:\n${alerts.slice(0, 4).map((a) => `- ${a.title}`).join("\n")}` : ""}`,
        navigate: [go("/dungeon", "Enter the Dungeon")],
      };
    }
    case "bought": {
      const parsed = parsePurchase(input);
      if (!parsed) {
        return { intent, text: "Tell me what it is and what you paid, like: I just bought a Dell XPS 13 for $1,299." };
      }
      if (parsed.recurring) {
        if (!parsed.amount) return { intent, text: `What does ${parsed.name} cost, and how often is it billed?` };
        const r = run("propose_possession", { kind: "feeder", subtype: "other", name: parsed.name, amount: parsed.amount, cycle: /year|yr/i.test(input) ? "yearly" : "monthly" });
        if (r.error) return { intent, text: String(r.error) };
        return { intent, text: `A new feeder. Shall I summon it into the House?`, proposal: r as unknown as Proposal };
      }
      const r = run("propose_possession", { kind: "ward", subtype: "electronics", name: parsed.name, durationMonths: "12" });
      if (r.error) return { intent, text: String(r.error) };
      return {
        intent,
        text: `A new ward. I assumed a 12 month warranty starting today. Adjust it after saving if yours differs. Shall I add it?`,
        proposal: r as unknown as Proposal,
      };
    }
    default:
      return {
        intent: "help",
        text: "I can tell you what is draining you, what you can exorcise, which wards are weakening, what rituals are coming, and whether anything you own is cursed. You can also say: I just bought something.",
      };
  }
}

export const SUGGESTED_INTENTS = [
  "I just bought something…",
  "What's draining me this month?",
  "What rituals hit in the next 30 days?",
  "Which wards are weakening?",
  "What can I exorcise?",
  "House summary",
] as const;
