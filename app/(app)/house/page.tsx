"use client";

import Link from "next/link";
import * as React from "react";
import { ArrowRight } from "lucide-react";
import { VitalityVial } from "@/components/art/vitality-vial";
import { ActivityTimeline } from "@/components/house/activity-timeline";
import { DrainChart } from "@/components/house/drain-chart";
import { PossessionsTable } from "@/components/house/possessions-table";
import { ExtensionHint } from "@/components/house/extension-hint";
import { HouseMoon } from "@/components/house/house-moon";
import { Card as Panel, CardContent as PanelBody } from "@/components/ui/card";
import { PageHeader } from "@/components/shared/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { drainSeries, formatMoney, lifetimeSpend } from "@/lib/engine";
import { useHouse, useIntel } from "@/lib/repo/house-provider";
import { cn } from "@/lib/utils";

const SEVERITY_TONE = { severe: "text-blood", warn: "text-ember", info: "text-spectre" } as const;

export default function HousePage() {
  const { snapshot, now } = useHouse();
  const { vitality, drain, alerts } = useIntel();
  const currency = snapshot.house.currency;

  const series = React.useMemo(() => drainSeries(snapshot, now, 12), [snapshot, now]);
  const lifetime = snapshot.possessions.reduce((n, p) => (p.kind === "feeder" ? n + lifetimeSpend(p, now) : n), 0);
  const top = alerts[0];

  return (
    <>
      <HouseMoon />
      <PageHeader
        sticky={false}
        kicker="Overview"
        title="The House"
        description={
          alerts.length === 0
            ? "The House is quiet. Nothing has moved."
            : `Something moves. ${alerts.length} thing${alerts.length === 1 ? "" : "s"} want your attention.`
        }
      />
      <ExtensionHint />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="font-display text-sm tracking-[0.2em] text-muted-foreground">VITALITY</CardTitle>
          </CardHeader>
          <CardContent className="flex items-center gap-4">
            <VitalityVial score={vitality.score} className="h-24 w-12" />
            <div>
              <p className="font-display text-4xl tabular-nums" data-testid="vitality-score">
                {vitality.score}
              </p>
              <p className="text-xs font-semibold tracking-wider text-muted-foreground">{vitality.label}</p>
              {vitality.penalties.length > 0 && (
                <ul className="mt-2 space-y-0.5 text-xs text-muted-foreground">
                  {vitality.penalties.slice(0, 3).map((p) => (
                    <li key={p.reason}>
                      <span className="text-blood">−{p.points}</span> {p.reason}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="font-display text-sm tracking-[0.2em] text-muted-foreground">DRAIN</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-4 sm:grid-cols-[auto_1fr] sm:items-center">
            <div className="space-y-2">
              <div>
                <p className="font-display text-4xl tabular-nums text-blood" data-testid="monthly-drain">
                  {formatMoney(drain.totalMinor, currency)}
                </p>
                <p className="text-xs text-muted-foreground">every month</p>
              </div>
              <dl className="grid grid-cols-2 gap-x-6 text-xs">
                <div>
                  <dt className="text-muted-foreground">Per year</dt>
                  <dd className="tabular-nums">{formatMoney(drain.totalMinor * 12, currency, { compact: true })}</dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Lifetime consumed</dt>
                  <dd className="tabular-nums">{formatMoney(lifetime, currency, { compact: true })}</dd>
                </div>
              </dl>
            </div>
            <DrainChart points={series} currency={currency} />
          </CardContent>
        </Card>
      </div>

      {top && (
        <Card className="mt-4 border-blood/40 glow-blood">
          <CardContent className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className={cn("text-[0.65rem] font-semibold uppercase tracking-[0.22em]", SEVERITY_TONE[top.severity])}>
                Something moves
              </p>
              <p className="font-display text-lg tracking-wide">{top.title}</p>
              <p className="text-sm text-muted-foreground">{top.body}</p>
            </div>
            <Link href="/dungeon" className={cn(buttonVariants(), "shrink-0")}>
              Enter the Dungeon <ArrowRight />
            </Link>
          </CardContent>
        </Card>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <PossessionsTable />
        </div>
        <section aria-labelledby="activity-h" className="lg:pt-[3.25rem]">
          <Panel className="recent-movement">
            <PanelBody>
              <h2 id="activity-h" className="mb-4 font-display text-lg tracking-wide">
                Recent movement
              </h2>
              <ActivityTimeline items={snapshot.activity} now={now} />
            </PanelBody>
          </Panel>
        </section>
      </div>
    </>
  );
}
