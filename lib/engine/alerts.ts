import type { HouseSnapshot } from "@/lib/domain/types";
import { isLicense, isRelic, isWard } from "@/lib/domain/types";
import { activeFeeders, feederMonthly, monthsWithoutUse, mutation, usageContext, usageState } from "./feeders";
import { formatMoney } from "./money";
import { formatDate, toDate } from "./time";
import { expiryStatus, wardStatus, WARD_SEVERE_DAYS } from "./wards";
import { feederVerdict } from "./verdict";

export type AlertCategory =
  | "haunts"
  | "safety"
  | "savings"
  | "coverage"
  | "policy"
  | "compliance"
  | "usage"
  | "other";
export type Severity = "info" | "warn" | "severe";

export interface Alert {
  /** Deterministic: `${rule}:${subjectId}`. Lets dismiss/snooze state survive re-scans. */
  id: string;
  category: AlertCategory;
  severity: Severity;
  /** Horror-voiced headline. */
  title: string;
  body: string;
  possessionId?: string;
  savingsMinor?: number;
  currency?: string;
  href?: string;
  externalUrl?: string;
  /** A starter question for the Confessor. */
  askPrompt: string;
}

const SEVERITY_RANK: Record<Severity, number> = { severe: 3, warn: 2, info: 1 };

/** Derive every alert from the House. Pure: same snapshot and clock give the same alerts. */
export function deriveAlerts(s: HouseSnapshot, now: Date): Alert[] {
  const out: Alert[] = [];

  for (const f of activeFeeders(s)) {
    const verdict = feederVerdict(f, s, now);
    const mut = mutation(f, now);
    if (mut) {
      out.push({
        id: `mutation:${f.id}`,
        category: "savings",
        severity: "warn",
        title: `THE CREATURE HAS GROWN: ${f.name}`,
        body: `Price rose from ${formatMoney(mut.fromMinor, f.currency)} to ${formatMoney(mut.toMinor, f.currency)} (+${mut.pctIncrease}%).`,
        possessionId: f.id,
        savingsMinor: (mut.toMinor - mut.fromMinor) * 12,
        currency: f.currency,
        href: `/feeders#${f.id}`,
        askPrompt: `${f.name} just got more expensive. Is it still worth keeping?`,
      });
    }
    const usage = usageState(f, now, usageContext(s));
    if (usage === "unknown") {
      out.push({
        id: `usage:${f.id}`,
        category: "usage",
        severity: "info",
        title: `CAN'T TELL IF YOU USE ${f.name.toUpperCase()}`,
        body: verdict.reason,
        possessionId: f.id,
        href: `/dungeon?room=feeding#${f.id}`,
        askPrompt: `Do I still use ${f.name}? Help me decide.`,
      });
    }
    if (usage === "dormant") {
      const safe = verdict.kind === "safe_to_exorcise";
      const idle = monthsWithoutUse(f, now);
      out.push({
        id: `${safe ? "exorcise" : "dormant"}:${f.id}`,
        category: safe ? "savings" : "usage",
        severity: safe && idle >= 6 ? "severe" : "warn",
        title: safe ? `${verdict.headline}: ${f.name}` : `DORMANT BUT ALIVE: ${f.name}`,
        body: `${verdict.reason} ${verdict.action}`,
        possessionId: f.id,
        savingsMinor: feederMonthly(f) * 12,
        currency: f.currency,
        href: `/dungeon?room=feeding#${f.id}`,
        askPrompt: `Should I exorcise ${f.name}?`,
      });
    }
  }

  for (const w of s.possessions.filter(isWard)) {
    const st = wardStatus(w, now);
    if (st.state === "weakening") {
      out.push({
        id: `ward:${w.id}`,
        category: "coverage",
        severity: st.daysLeft <= WARD_SEVERE_DAYS ? "severe" : "warn",
        title: `WARD WEAKENING: ${w.name}`,
        body: `${st.message} Gather the receipt and serial number now so a claim is ready before coverage ends.`,
        possessionId: w.id,
        href: `/wards#${w.id}`,
        askPrompt: `What protection is left on ${w.name} and what should I do before it expires?`,
      });
    }
  }

  for (const c of s.curses.filter((c) => c.status === "active")) {
    const owner = s.possessions.find((p) => p.id === c.possessionId);
    out.push({
      id: `curse:${c.id}`,
      category: "safety",
      severity: "severe",
      title: `CURSED OBJECT DETECTED: ${owner?.name ?? c.title}`,
      body: `${c.hazard}${c.remedy ? ` Remedy: ${c.remedy}` : ""}`,
      possessionId: c.possessionId,
      href: `/curses#${c.id}`,
      externalUrl: c.url,
      askPrompt: `Explain the recall on ${owner?.name ?? "my item"} and what I should do.`,
    });
  }

  for (const p of s.possessions) {
    if (isLicense(p) || isRelic(p)) {
      const st = expiryStatus(p, now);
      if (st.state === "expiring" || st.state === "expired") {
        out.push({
          id: `expiry:${p.id}`,
          category: "compliance",
          severity: st.state === "expired" || (st.daysLeft ?? 99) <= 14 ? "severe" : "warn",
          title:
            st.state === "expired"
              ? `LAPSED: ${p.name}`
              : `${p.name.toUpperCase()} EXPIRES IN ${st.daysLeft} DAYS`,
          body:
            st.state === "expired"
              ? `This lapsed on ${formatDate(p.expiresAt!)}. Renew it as soon as you can.`
              : `Expires ${formatDate(p.expiresAt!)}. Renewals can take weeks, so start now.`,
          possessionId: p.id,
          href: `/wards#${p.id}`,
          askPrompt: `How do I renew ${p.name}?`,
        });
      }
    }
  }

  const pending = s.haunts.filter((h) => h.status === "pending");
  if (pending.length) {
    out.push({
      id: "haunts:pending",
      category: "haunts",
      severity: "info",
      title: `${pending.length} HAUNT${pending.length === 1 ? "" : "S"} AWAIT JUDGMENT`,
      body: "Something new has been detected. Approve it into the House or banish it.",
      href: "/haunts",
      askPrompt: "What are these pending haunts?",
    });
  }

  return out
    .filter((a) => {
      const st = s.house.alertStates[a.id];
      if (!st) return true;
      if (st.state === "snoozed") return st.until ? toDate(st.until).getTime() <= now.getTime() : false;
      return false;
    })
    .sort(
      (a, b) =>
        SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity] || (b.savingsMinor ?? 0) - (a.savingsMinor ?? 0),
    );
}

export function alertSummary(alerts: Alert[]) {
  return {
    total: alerts.length,
    severe: alerts.filter((a) => a.severity === "severe").length,
    byCategory: alerts.reduce<Record<string, number>>((m, a) => ((m[a.category] = (m[a.category] ?? 0) + 1), m), {}),
  };
}

