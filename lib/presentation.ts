import type { CreatureKind, CreatureState } from "@/components/art/creature";
import { FEEDER_CREATURE } from "@/components/art/creature";
import type { HouseSnapshot, Possession } from "@/lib/domain/types";
import {
  isDormant,
  mutation,
  wardStatus,
  expiryStatus,
  BADGE_LABEL,
  feederBadges,
  formatMoney,
  NO_OBSERVATION,
  usageContext,
  type UsageContext,
  type FeederBadge,
} from "@/lib/engine";

/** Which creature represents a possession, and what mood it is in. One place, so every page agrees. */
export function creatureFor(p: Possession, now: Date, s?: HouseSnapshot): { kind: CreatureKind; state: CreatureState } {
  switch (p.kind) {
    case "feeder": {
      const kind = FEEDER_CREATURE[p.subtype];
      if (p.status === "defeated") return { kind, state: "defeated" };
      if (mutation(p, now)) return { kind, state: "grown" };
      if (isDormant(p, now, s ? usageContext(s) : NO_OBSERVATION)) return { kind, state: "dormant" };
      return { kind, state: "feeding" };
    }
    case "ward": {
      if (s?.curses.some((c) => c.possessionId === p.id && c.status === "active")) return { kind: "hex", state: "cursed" };
      const st = wardStatus(p, now).state;
      return { kind: "sentinel", state: st === "weakening" ? "weakening" : st === "expired" ? "defeated" : "calm" };
    }
    case "license": {
      const st = expiryStatus(p, now).state;
      return { kind: "seal", state: st === "expiring" ? "weakening" : st === "expired" ? "defeated" : "calm" };
    }
    case "relic": {
      const st = expiryStatus(p, now).state;
      return { kind: "relic", state: st === "expiring" ? "weakening" : st === "expired" ? "defeated" : "calm" };
    }
  }
}

/** One-line summary for lists: what it costs or when it ends, and a status in the House's voice. */
export function summarize(p: Possession, now: Date, ctx: UsageContext): { value: string; status: string; tone: "blood" | "ember" | "ecto" | "spectre" | "muted" } {
  switch (p.kind) {
    case "feeder": {
      if (p.status === "defeated") {
        return {
          value: p.recoveredMinor ? `${formatMoney(p.recoveredMinor, p.currency)} recovered` : "Exorcised",
          status: "EXORCISED",
          tone: "muted",
        };
      }
      const badge = feederBadges(p, now, ctx)[0];
      const per = { weekly: "wk", monthly: "mo", quarterly: "qtr", yearly: "yr" }[p.cycle];
      return {
        value: `${formatMoney(p.amountMinor, p.currency)} / ${per}`,
        status: BADGE_LABEL[badge],
        tone: badge === "FEEDING" ? "blood" : badge === "MUTATION" ? "spectre" : badge === "USAGE_UNKNOWN" ? "muted" : "ember",
      };
    }
    case "ward": {
      const st = wardStatus(p, now);
      return {
        value: st.state === "expired" ? "Expired" : `${st.daysLeft} days left`,
        status: st.state === "active" ? "WARD ACTIVE" : st.label,
        tone: st.state === "active" ? "ecto" : st.state === "weakening" ? "ember" : "muted",
      };
    }
    case "license":
    case "relic": {
      const st = expiryStatus(p, now);
      if (st.state === "none") return { value: "No expiry", status: "KEPT", tone: "ecto" };
      return {
        value: st.state === "expired" ? "Lapsed" : `${st.daysLeft} days left`,
        status: st.state === "valid" ? "VALID" : st.state === "expiring" ? "FADING" : "LAPSED",
        tone: st.state === "valid" ? "ecto" : st.state === "expiring" ? "ember" : "blood",
      };
    }
  }
}

export const TONE_CLASS = {
  blood: "text-blood",
  ember: "text-ember",
  ecto: "text-ecto",
  spectre: "text-spectre",
  muted: "text-muted-foreground",
} as const;

export const BADGE_TONE: Record<FeederBadge, string> = {
  MUTATION: "border-spectre/50 bg-spectre/10 text-spectre",
  DORMANT_BUT_ALIVE: "border-ember/50 bg-ember/10 text-ember",
  USAGE_UNKNOWN: "border-border bg-muted text-muted-foreground",
  RITUAL_SOON: "border-ember/40 bg-ember/10 text-ember",
  FEEDING: "border-blood/50 bg-blood/10 text-blood",
  DEFEATED: "border-border bg-muted text-muted-foreground",
};

export { BADGE_LABEL, feederBadges };

export const KIND_LABEL: Record<Possession["kind"], string> = {
  feeder: "Feeder",
  ward: "Ward",
  license: "License",
  relic: "Relic",
};

export const SUBTYPE_LABEL: Record<string, string> = {
  streaming: "Streaming",
  software: "Software",
  apps: "Apps",
  cloud: "Cloud",
  fitness: "Fitness",
  news: "News",
  other: "Other",
  electronics: "Electronics",
  appliances: "Appliances",
  vehicle: "Vehicle",
  furniture: "Furniture",
  passport: "Passport",
  drivers_license: "Driver's license",
  work_permit: "Work permit",
  visa: "Visa",
  professional: "Professional license",
  insurance: "Insurance",
  contract: "Contract",
  certificate: "Certificate",
  tax: "Tax",
};
