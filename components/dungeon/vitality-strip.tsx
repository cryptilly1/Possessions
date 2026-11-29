"use client";

import { VitalityVial } from "@/components/art/vitality-vial";
import { Card, CardContent } from "@/components/ui/card";
import { formatMoney } from "@/lib/engine";
import { useHouse, useIntel } from "@/lib/repo/house-provider";

export function VitalityStrip() {
  const { snapshot } = useHouse();
  const { vitality } = useIntel();
  const v = vitality.vitals;
  const cur = snapshot.house.currency;

  const stats: { label: string; value: string; testId?: string }[] = [
    { label: "Monthly drain", value: formatMoney(v.monthlyDrainMinor, cur) },
    { label: "Drain from dormant feeders", value: `${Math.round(v.dormantShare * 100)}%` },
    { label: "Active feeders", value: String(v.activeFeeders) },
    { label: "Wards weakening", value: String(v.weakeningWards) },
    { label: "Active curses", value: String(v.activeCurses) },
    { label: "Recovered", value: formatMoney(v.recoveredMinor, cur, { compact: true }) },
  ];

  return (
    <Card className="mb-6">
      <CardContent className="flex flex-wrap items-center gap-6">
        <div className="flex items-center gap-4">
          <VitalityVial score={vitality.score} className="h-20 w-10" />
          <div>
            <p className="text-[0.65rem] font-semibold uppercase tracking-[0.22em] text-muted-foreground">Blood</p>
            <p className="font-display text-4xl tabular-nums" data-testid="dungeon-vitality">
              {vitality.score}
            </p>
            <p className="text-xs font-semibold tracking-wider">{vitality.label}</p>
          </div>
        </div>
        <dl className="grid flex-1 grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 lg:grid-cols-6">
          {stats.map((s) => (
            <div key={s.label}>
              <dt className="text-[0.65rem] uppercase tracking-wider text-muted-foreground">{s.label}</dt>
              <dd className="font-display text-lg tabular-nums">{s.value}</dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}
