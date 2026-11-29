import type { HouseSnapshot } from "@/lib/domain/types";
import { isLicense, isWard } from "@/lib/domain/types";
import { activeFeeders, feederMonthly, isDormant, monthlyDrain, mutation, usageContext } from "./feeders";
import { wardStatus } from "./wards";

export type VitalityLevel = "thriving" | "strained" | "failing" | "critical";

export interface Vitality {
  /** 0 to 100. Low vitality means feeders are winning or wards are failing. */
  score: number;
  level: VitalityLevel;
  label: string;
  penalties: { reason: string; points: number }[];
  vitals: {
    monthlyDrainMinor: number;
    dormantShare: number;
    activeFeeders: number;
    weakeningWards: number;
    activeCurses: number;
    recoveredMinor: number;
  };
}

const LEVELS: { min: number; level: VitalityLevel; label: string }[] = [
  { min: 75, level: "thriving", label: "THE HOUSE BREATHES" },
  { min: 50, level: "strained", label: "THE HOUSE IS UNEASY" },
  { min: 25, level: "failing", label: "THE HOUSE IS BLEEDING" },
  { min: 0, level: "critical", label: "THE HOUSE IS DYING" },
];

export function vitality(s: HouseSnapshot, now: Date): Vitality {
  const feeders = activeFeeders(s);
  const totalMonthly = feeders.reduce((n, f) => n + feederMonthly(f), 0);
  const usage = usageContext(s);
  // Only confident dormancy costs vitality. "Can't tell" is not evidence of waste.
  const dormantMonthly = feeders.filter((f) => isDormant(f, now, usage)).reduce((n, f) => n + feederMonthly(f), 0);
  const dormantShare = totalMonthly === 0 ? 0 : dormantMonthly / totalMonthly;

  const wards = s.possessions.filter(isWard);
  const weakening = wards.filter((w) => wardStatus(w, now).state === "weakening").length;
  const broken = wards.filter((w) => wardStatus(w, now).state === "expired").length;
  const activeCurses = s.curses.filter((c) => c.status === "active").length;
  const mutations = feeders.filter((f) => mutation(f, now)).length;
  const expiredLicenses = s.possessions.filter(isLicense).filter((l) => l.status === "active" && new Date(l.expiresAt) < now).length;

  const penalties = [
    { reason: "Dormant feeders drink your money", points: Math.min(35, Math.round(dormantShare * 35)) },
    { reason: "Wards weakening or broken", points: Math.min(25, weakening * 8 + broken * 4) },
    { reason: "Active curses", points: Math.min(30, activeCurses * 15) },
    { reason: "Price mutations", points: Math.min(10, mutations * 5) },
    { reason: "Lapsed licenses", points: Math.min(10, expiredLicenses * 10) },
  ].filter((p) => p.points > 0);

  const score = Math.max(0, Math.min(100, 100 - penalties.reduce((n, p) => n + p.points, 0)));
  const level = LEVELS.find((l) => score >= l.min)!;

  return {
    score,
    level: level.level,
    label: level.label,
    penalties,
    vitals: {
      monthlyDrainMinor: monthlyDrain(s).totalMinor,
      dormantShare,
      activeFeeders: feeders.length,
      weakeningWards: weakening,
      activeCurses,
      recoveredMinor: s.possessions.reduce((n, p) => n + (p.kind === "feeder" ? (p.recoveredMinor ?? 0) : 0), 0),
    },
  };
}
