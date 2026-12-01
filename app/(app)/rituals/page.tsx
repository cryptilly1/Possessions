"use client";

import Link from "next/link";
import * as React from "react";
import { BellRing, Check, Clock, LayoutGrid, List } from "lucide-react";
import { EmptyState } from "@/components/shared/empty-state";
import { FillPage, FillScroll } from "@/components/shared/fill-page";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Ritual } from "@/lib/domain/types";
import { snoozeUntil } from "@/lib/domain/ops";
import { computeRituals, daysUntil, filterRituals, formatDate, type RitualFilter } from "@/lib/engine";
import { useHouse } from "@/lib/repo/house-provider";
import { cn } from "@/lib/utils";

const FILTERS: { value: RitualFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "today", label: "Today" },
  { value: "week", label: "This week" },
  { value: "overdue", label: "Overdue" },
  { value: "money", label: "Money" },
  { value: "compliance", label: "Compliance" },
  { value: "safety", label: "Safety" },
];

function when(r: Ritual, now: Date): { text: string; tone: string } {
  const d = daysUntil(r.dueAt, now);
  if (d < 0) return { text: `OVERDUE BY ${-d} DAY${d === -1 ? "" : "S"}`, tone: "text-blood" };
  if (d === 0) return { text: "TODAY", tone: "text-blood" };
  if (d <= 7) return { text: `IN ${d} DAY${d === 1 ? "" : "S"}`, tone: "text-ember" };
  return { text: `IN ${d} DAYS`, tone: "text-muted-foreground" };
}

export default function RitualsPage() {
  const { snapshot, now, apply } = useHouse();
  const [filter, setFilter] = React.useState<RitualFilter>("all");
  const [view, setView] = React.useState<"list" | "board">("list");

  const all = React.useMemo(() => computeRituals(snapshot, now), [snapshot, now]);
  const shown = filterRituals(all, filter, now);
  const nameOf = (id?: string) => snapshot.possessions.find((p) => p.id === id)?.name;

  const act = (r: Ritual, status: "done" | "snoozed", days?: number) =>
    apply({
      type: "ritual.setState",
      ritualId: r.id,
      status,
      snoozedUntil: status === "snoozed" ? snoozeUntil(now, days ?? 1) : undefined,
      seed: { label: r.label, dueAt: r.dueAt, category: r.category, possessionId: r.possessionId },
    });

  const Card_ = ({ r }: { r: Ritual }) => {
    const w = when(r, now);
    return (
      <Card id={r.id} data-testid={`ritual-${r.id}`}>
        <CardContent className="flex flex-wrap items-center gap-3">
          <BellRing className={cn("size-5 shrink-0", w.tone)} />
          <div className="min-w-0 flex-1">
            <p className="font-medium">{r.label}</p>
            <p className="text-xs text-muted-foreground">
              <span className={cn("font-semibold tracking-wider", w.tone)}>{w.text}</span> · {formatDate(r.dueAt)}
              {nameOf(r.possessionId) && r.label.indexOf(nameOf(r.possessionId)!) === -1 ? ` · ${nameOf(r.possessionId)}` : ""}
            </p>
          </div>
          <Badge variant="outline" className="text-[0.62rem] uppercase tracking-wider">
            {r.category}
          </Badge>
          <div className="flex gap-1">
            <Button size="sm" variant="outline" onClick={() => void act(r, "snoozed", 1)} aria-label={`Snooze 1 day: ${r.label}`}>
              <Clock /> 1 day
            </Button>
            <Button size="sm" variant="outline" onClick={() => void act(r, "snoozed", 7)} aria-label={`Snooze 7 days: ${r.label}`}>
              7 days
            </Button>
            <Button size="sm" onClick={() => void act(r, "done")} aria-label={`Mark ${r.label} done`}>
              <Check /> Done
            </Button>
            {r.possessionId && (
              <Link href={snapshot.possessions.find((p) => p.id === r.possessionId)?.kind === "feeder" ? `/feeders#${r.possessionId}` : `/wards#${r.possessionId}`}>
                <Button size="sm" variant="ghost" tabIndex={-1}>
                  Open
                </Button>
              </Link>
            )}
          </div>
        </CardContent>
      </Card>
    );
  };

  const columns: { title: string; items: Ritual[] }[] = [
    { title: "Overdue", items: shown.filter((r) => daysUntil(r.dueAt, now) < 0) },
    { title: "Next 7 days", items: shown.filter((r) => daysUntil(r.dueAt, now) >= 0 && daysUntil(r.dueAt, now) <= 7) },
    { title: "Later", items: shown.filter((r) => daysUntil(r.dueAt, now) > 7) },
  ];

  return (
    <FillPage>
      <PageHeader
        kicker="Renewals and reminders"
        title="Rituals"
        description="Omens that fire before a renewal, an expiry or a deadline. Defaults come from your Sanctum settings."
        actions={
          <div className="flex rounded-lg border border-border p-0.5" role="group" aria-label="View">
            <Button size="sm" variant={view === "list" ? "secondary" : "ghost"} onClick={() => setView("list")} aria-pressed={view === "list"}>
              <List /> List
            </Button>
            <Button size="sm" variant={view === "board" ? "secondary" : "ghost"} onClick={() => setView("board")} aria-pressed={view === "board"}>
              <LayoutGrid /> Board
            </Button>
          </div>
        }
      />

      <Tabs value={filter} onValueChange={(v) => setFilter(v as RitualFilter)} className="mb-4 shrink-0">
        <TabsList className="flex-wrap">
          {FILTERS.map((f) => (
            <TabsTrigger key={f.value} value={f.value}>
              {f.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <FillScroll>
      {shown.length === 0 ? (
        <EmptyState creature="specter" title="No rituals pending" body="No omens match this filter. Anything you snooze returns when its time is up." />
      ) : view === "list" ? (
        <ul className="grid gap-2">
          {shown.map((r) => (
            <li key={r.id}>
              <Card_ r={r} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="grid gap-4 md:grid-cols-3">
          {columns.map((c) => (
            <section key={c.title} aria-label={c.title} className="space-y-2">
              <h2 className="text-xs font-semibold uppercase tracking-[0.22em] text-muted-foreground">
                {c.title} <span className="tabular-nums">({c.items.length})</span>
              </h2>
              {c.items.map((r) => (
                <Card_ key={r.id} r={r} />
              ))}
            </section>
          ))}
        </div>
      )}
      </FillScroll>
    </FillPage>
  );
}
