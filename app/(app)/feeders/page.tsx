"use client";

import Link from "next/link";
import { Pencil } from "lucide-react";
import { Creature } from "@/components/art/creature";
import { UsageQuestion } from "@/components/dungeon/usage-question";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  BADGE_LABEL,
  feederBadges,
  feederMonthly,
  feederVerdict,
  formatDate,
  formatMoney,
  lifetimeSpend,
  monthsActive,
  monthsWithoutUse,
  mutation,
  nextRenewal,
  daysUntil,
  usageContext,
} from "@/lib/engine";
import type { Feeder } from "@/lib/domain/types";
import { BADGE_TONE, creatureFor } from "@/lib/presentation";
import { useHouse, useIntel } from "@/lib/repo/house-provider";
import { descendOnClick } from "@/lib/haunt/fx-store";
import { openOnCardClick, useUi } from "@/lib/ui-store";
import { cn } from "@/lib/utils";

export default function FeedersPage() {
  const { snapshot, now } = useHouse();
  const { drain } = useIntel();
  const openSummon = useUi((s) => s.openSummon);
  const openDetails = useUi((s) => s.openDetails);
  const feeders = snapshot.possessions.filter((p): p is Feeder => p.kind === "feeder" && p.status === "active");
  const sorted = [...feeders].sort((a, b) => feederMonthly(b) - feederMonthly(a));

  return (
    <>
      <PageHeader
        kicker="Subscriptions and recurring payments"
        title="Feeders"
        description={
          feeders.length
            ? `${feeders.length} creatures drink ${formatMoney(drain.totalMinor, drain.currency)} a month.`
            : "Nothing is feeding on you. Yet."
        }
        actions={<Button onClick={() => openSummon({ kind: "feeder" })}>Summon a feeder</Button>}
      />

      {sorted.length === 0 ? (
        <EmptyState
          creature="vampire"
          title="No feeders found"
          body="Add a subscription, or drop a receipt on the House and let the Dungeon find it."
          action={<Button onClick={() => openSummon({ kind: "feeder" })}>Summon a feeder</Button>}
        />
      ) : (
        <ul className="grid gap-3">
          {sorted.map((f) => {
            const c = creatureFor(f, now, snapshot);
            const badges = feederBadges(f, now, usageContext(snapshot));
            const mut = mutation(f, now);
            const idle = monthsWithoutUse(f, now);
            const renewal = nextRenewal(f, now);
            const v = feederVerdict(f, snapshot, now);
            return (
              <li key={f.id} id={f.id} data-possession-card={f.id}>
                <Card className="cursor-pointer transition-colors target:border-blood/70 hover:border-blood/40" onClick={openOnCardClick(() => openDetails(f.id))}>
                  <CardContent className="flex flex-wrap items-start gap-4">
                    <Creature kind={c.kind} state={c.state} className="size-16" title={`${f.name}, ${c.state}`} />
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="font-display text-lg tracking-wide">
                          <button type="button" onClick={() => openDetails(f.id)} className="text-left underline-offset-4 hover:underline focus-visible:underline">
                            {f.name}
                          </button>
                        </h2>
                        {badges.map((b) => (
                          <Badge key={b} variant="outline" className={cn("text-[0.62rem] tracking-wider", BADGE_TONE[b])}>
                            {BADGE_LABEL[b]}
                          </Badge>
                        ))}
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {mut
                          ? `Grew from ${formatMoney(mut.fromMinor, f.currency)} to ${formatMoney(mut.toMinor, f.currency)} (+${mut.pctIncrease}%). `
                          : ""}
                        {idle >= 2
                          ? `Fed for ${monthsActive(f, now)} months. Last meaningful use ${idle} months ago.`
                          : `Fed for ${monthsActive(f, now)} months and in use.`}
                      </p>
                      <dl className="flex flex-wrap gap-x-8 gap-y-1 text-xs">
                        <div>
                          <dt className="text-muted-foreground">Drain</dt>
                          <dd className="tabular-nums">{formatMoney(feederMonthly(f), f.currency)} / month</dd>
                        </div>
                        <div>
                          <dt className="text-muted-foreground">Lifetime consumed</dt>
                          <dd className="tabular-nums">{formatMoney(lifetimeSpend(f, now), f.currency)}</dd>
                        </div>
                        {renewal && (
                          <div>
                            <dt className="text-muted-foreground">Renewal ritual</dt>
                            <dd>
                              {formatDate(renewal)} ({daysUntil(renewal, now)} days)
                            </dd>
                          </div>
                        )}
                      </dl>
                      {v.needsUsageAnswer && <UsageQuestion feeder={f} />}
                      {v.kind !== "keep" && (
                        <p className="rounded-md border border-border bg-muted/40 px-3 py-2 text-sm">
                          <span className="font-display tracking-wider text-blood">{v.headline}</span> · {v.action}
                        </p>
                      )}
                    </div>
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" onClick={() => openSummon({ editId: f.id })}>
                        <Pencil /> Edit
                      </Button>
                      {v.kind !== "keep" && (
                        <Link href={`/dungeon?room=feeding#${f.id}`} onClick={descendOnClick(`/dungeon?room=feeding#${f.id}`)} className={buttonVariants({ size: "sm" })}>
                          Investigate
                        </Link>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
