"use client";

import { Creature } from "@/components/art/creature";
import { EmptyState } from "@/components/shared/empty-state";
import { Card, CardContent } from "@/components/ui/card";
import type { Feeder } from "@/lib/domain/types";
import { defeatedFeeders, formatDate, formatMoney, lifetimeSpend, monthsActive } from "@/lib/engine";
import { creatureFor } from "@/lib/presentation";
import { useHouse } from "@/lib/repo/house-provider";

/** Defeated feeders, and the money you took back. */
export function GraveyardRoom() {
  const { snapshot, now } = useHouse();
  const dead = defeatedFeeders(snapshot).sort((a, b) => (b.defeatedAt ?? "").localeCompare(a.defeatedAt ?? ""));
  const cur = snapshot.house.currency;
  const total = dead.reduce((n, f) => n + (f.recoveredMinor ?? 0), 0);

  if (dead.length === 0) {
    return (
      <EmptyState
        creature="revenant"
        title="The Graveyard is empty"
        body="Nothing has been defeated yet. When you exorcise a feeder it rests here, with the money you recovered."
      />
    );
  }

  return (
    <div className="space-y-4">
      <Card className="border-ecto/40 glow-ecto">
        <CardContent>
          <p className="text-[0.65rem] font-semibold uppercase tracking-[0.22em] text-muted-foreground">Recovered so far</p>
          <p className="font-display text-4xl tabular-nums text-ecto" data-testid="graveyard-total">
            {formatMoney(total, cur)}
          </p>
          <p className="text-xs text-muted-foreground">Spend avoided over the 12 months after each exorcism.</p>
        </CardContent>
      </Card>

      <ul className="grid gap-3">
        {dead.map((f: Feeder) => {
          const c = creatureFor(f, now, snapshot);
          return (
            <li key={f.id}>
              <Card data-testid={`grave-${f.id}`}>
                <CardContent className="flex items-center gap-4">
                  <Creature kind={c.kind} state="defeated" className="size-14" animate={false} />
                  <div className="min-w-0 flex-1">
                    <p className="text-[0.65rem] font-semibold uppercase tracking-[0.22em] text-muted-foreground">Defeated</p>
                    <h3 className="font-display text-lg tracking-wide">{f.name}</h3>
                    <p className="text-sm text-muted-foreground">
                      Fed for {monthsActive(f, now)} months, {formatMoney(lifetimeSpend(f, now), f.currency)} consumed
                      {f.defeatedAt ? ` · defeated ${formatDate(f.defeatedAt)}` : ""}
                    </p>
                  </div>
                  <p className="text-right font-display text-xl tabular-nums text-ecto">
                    {formatMoney(f.recoveredMinor ?? 0, f.currency)}
                    <span className="block text-[0.65rem] font-sans uppercase tracking-wider text-muted-foreground">recovered</span>
                  </p>
                </CardContent>
              </Card>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
