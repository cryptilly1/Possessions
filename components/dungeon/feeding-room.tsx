"use client";

import Link from "next/link";
import { Creature } from "@/components/art/creature";
import { UsageQuestion } from "./usage-question";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { Feeder } from "@/lib/domain/types";
import {
  BADGE_LABEL,
  feederBadges,
  feederMonthly,
  feederVerdict,
  formatDate,
  formatMoney,
  lifetimeSpend,
  monthlyDrain,
  monthsActive,
  monthsWithoutUse,
  usageContext,
} from "@/lib/engine";
import { BADGE_TONE, creatureFor } from "@/lib/presentation";
import { useHouse } from "@/lib/repo/house-provider";
import { cn } from "@/lib/utils";

const VERDICT_TONE = {
  safe_to_exorcise: "border-blood/60 text-blood",
  investigate: "border-ember/60 text-ember",
  caution: "border-ember/60 text-ember",
  keep: "border-ecto/50 text-ecto",
} as const;

/** What is consuming money, and why. */
export function FeedingRoom() {
  const { snapshot, now } = useHouse();
  const drain = monthlyDrain(snapshot);
  const feeders = drain.lines.map((l) => l.feeder);
  const needsAttention = feeders.filter((f) => feederVerdict(f, snapshot, now).kind !== "keep" || feederBadges(f, now, usageContext(snapshot))[0] === "MUTATION");

  return (
    <div className="space-y-6">
      <Card>
        <CardContent>
          <p className="mb-3 font-display text-sm tracking-[0.25em] text-muted-foreground">MONTHLY DRAIN</p>
          <ul className="space-y-1.5">
            {drain.lines.map(({ feeder: f, monthlyMinor }) => {
              const c = creatureFor(f, now, snapshot);
              return (
                <li key={f.id} className="flex items-center gap-3">
                  <Creature kind={c.kind} state={c.state} className="size-8" animate={false} />
                  <span className="flex-1 truncate">{f.name}</span>
                  <span className="font-display tabular-nums">{formatMoney(monthlyMinor, f.currency)}</span>
                </li>
              );
            })}
          </ul>
          <div className="mt-3 flex items-center justify-between border-t border-border pt-3">
            <span className="font-display tracking-[0.2em]">TOTAL DRAIN</span>
            <span className="font-display text-2xl tabular-nums text-blood" data-testid="feeding-total">
              {formatMoney(drain.totalMinor, drain.currency)} <span className="text-xs text-muted-foreground">/ month</span>
            </span>
          </div>
        </CardContent>
      </Card>

      {needsAttention.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
          Every feeder here is earning its keep. Nothing to investigate.
        </p>
      ) : (
        needsAttention.map((f) => <Investigation key={f.id} feeder={f} />)
      )}
    </div>
  );
}

function Investigation({ feeder: f }: { feeder: Feeder }) {
  const { snapshot, now } = useHouse();
  const v = feederVerdict(f, snapshot, now);
  const c = creatureFor(f, now, snapshot);
  const badges = feederBadges(f, now, usageContext(snapshot));
  const rite = snapshot.rites.find((r) => r.id === `rite:exorcise:${f.id}`);

  return (
    <Card id={f.id} className="target:border-blood/70" data-testid={`investigation-${f.id}`}>
      <CardContent className="space-y-4">
        <div className="flex items-start gap-4">
          <Creature kind={c.kind} state={c.state} className="size-16" title={f.name} />
          <div className="min-w-0 flex-1">
            <p className="text-[0.65rem] font-semibold uppercase tracking-[0.22em] text-muted-foreground">
              {v.kind === "keep" ? "Under watch" : "Unknown feeder detected"}
            </p>
            <h3 className="font-display text-xl tracking-wide">{f.name}</h3>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {badges.map((b) => (
                <Badge key={b} variant="outline" className={cn("text-[0.62rem] tracking-wider", BADGE_TONE[b])}>
                  {BADGE_LABEL[b]}
                </Badge>
              ))}
            </div>
          </div>
        </div>

        <dl className="grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
          <Row label="Cost" value={`${formatMoney(feederMonthly(f), f.currency)} / month`} />
          <Row label="Active for" value={`${monthsActive(f, now)} months`} />
          <Row
            label="Last meaningful usage"
            value={
              f.lastUsedAt
                ? `${formatDate(f.lastUsedAt)} (${monthsWithoutUse(f, now)} months ago${f.lastUsedSource === "manual" ? ", you told us" : f.lastUsedSource === "web" ? ", seen in your browser" : ""})`
                : "Nothing recorded"
            }
          />
          <Row label="Estimated lifetime spend" value={formatMoney(lifetimeSpend(f, now), f.currency)} />
        </dl>

        <div className={cn("rounded-lg border-2 p-4", VERDICT_TONE[v.kind])}>
          <p className="font-display text-lg tracking-[0.15em]" data-testid="verdict-headline">
            VERDICT: {v.headline}
          </p>
          <p className="mt-1 text-sm text-foreground">{v.action}</p>
          <p className="mt-1 text-xs text-muted-foreground">{v.reason}</p>
          {v.evidenceFound.length > 0 && (
            <p className="mt-2 text-xs text-muted-foreground">Evidence: {v.evidenceFound.join(", ")}</p>
          )}
        </div>

        {v.needsUsageAnswer && <UsageQuestion feeder={f} />}

        <div className="flex flex-wrap gap-2">
          {rite && rite.status !== "done" && rite.status !== "rejected" ? (
            <Link href={`/dungeon/rites#${encodeURIComponent(rite.id)}`} className={buttonVariants()}>
              Review the rite
            </Link>
          ) : null}
          <Link href={`/feeders#${f.id}`} className={buttonVariants({ variant: "outline" })}>
            Open feeder
          </Link>
        </div>
      </CardContent>
    </Card>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}
