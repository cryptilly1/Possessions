"use client";

import { Creature } from "@/components/art/creature";
import { EmptyState } from "@/components/shared/empty-state";
import { ScrollText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { Feeder } from "@/lib/domain/types";
import { claimTotals, defeatedFeeders, formatDate, formatMoney, lifetimeSpend, monthsActive } from "@/lib/engine";
import { creatureFor } from "@/lib/presentation";
import { useHouse } from "@/lib/repo/house-provider";
import { useUi } from "@/lib/ui-store";

/** Exorcised feeders, and the money you took back. */
export function GraveyardRoom() {
  const { snapshot, now } = useHouse();
  const dead = defeatedFeeders(snapshot).sort((a, b) => (b.defeatedAt ?? "").localeCompare(a.defeatedAt ?? ""));
  const cur = snapshot.house.currency;
  const total = dead.reduce((n, f) => n + (f.recoveredMinor ?? 0), 0);
  const claims = claimTotals(snapshot);

  if (dead.length === 0 && claims.paid.length === 0) {
    return (
      <EmptyState
        creature="revenant"
        title="The Graveyard is empty"
        body="Nothing has been exorcised yet. When you exorcise a feeder it rests here, with the money you recovered."
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
      <Card className="border-ecto/40 glow-ecto">
        <CardContent>
          <p className="text-[0.65rem] font-semibold uppercase tracking-[0.22em] text-muted-foreground">Recovered so far</p>
          <p className="font-display text-4xl tabular-nums text-ecto" data-testid="graveyard-total">
            {formatMoney(total, cur)}
          </p>
          <p className="text-xs text-muted-foreground">Spend avoided over the 12 months after each exorcism.</p>
        </CardContent>
      </Card>

      <Card className={claims.paid.length ? "border-ecto/40" : "border-dashed"} data-testid="claims-total-card">
        <CardContent className="space-y-2">
          <p className="text-[0.65rem] font-semibold uppercase tracking-[0.22em] text-muted-foreground">Money back from claims</p>
          <p className="font-display text-3xl tabular-nums text-ecto" data-testid="claims-total">
            {formatMoney(claims.paidMinor, cur)}
          </p>
          <p className="text-xs text-muted-foreground">
            {claims.paid.length
              ? `Refunds, repairs and replacements that actually came back, from ${claims.paid.length} claim${claims.paid.length === 1 ? "" : "s"}.`
              : "Nothing yet. Open a claim packet from a ward or a hex, and record what comes back."}
            {claims.filedCount ? ` ${claims.filedCount} filed and waiting.` : ""}
          </p>
          {claims.paid.length > 0 && (
            <ul className="divide-y divide-border rounded-md border border-border text-sm">
              {claims.paid.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-3 px-3 py-2">
                  <span className="min-w-0 truncate">
                    {r.title}
                    <span className="block text-xs text-muted-foreground">
                      {r.claim?.outcome} · {r.claim?.paidAt ? formatDate(r.claim.paidAt) : ""}
                      {r.claim?.reference ? ` · case ${r.claim.reference}` : ""}
                    </span>
                  </span>
                  <span className="shrink-0 tabular-nums text-ecto">{formatMoney(r.claim?.amountMinor ?? 0, r.claim?.currency ?? cur)}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
      </div>
      <ul className="grid gap-3">
        {dead.map((f: Feeder) => {
          const c = creatureFor(f, now, snapshot);
          return (
            <li key={f.id}>
              <Card id={f.id} data-testid={`grave-${f.id}`}>
                <CardContent className="flex flex-wrap items-center gap-4">
                  <Creature kind={c.kind} state="defeated" className="size-14" animate={false} />
                  <div className="min-w-0 flex-1">
                    <p className="text-[0.65rem] font-semibold uppercase tracking-[0.22em] text-muted-foreground">Exorcised</p>
                    <h3 className="font-display text-lg tracking-wide">{f.name}</h3>
                    <p className="text-sm text-muted-foreground">
                      Fed for {monthsActive(f, now)} months, {formatMoney(lifetimeSpend(f, now), f.currency)} consumed
                      {f.defeatedAt ? ` · exorcised ${formatDate(f.defeatedAt)}` : ""}
                    </p>
                  </div>
                  <div className="ml-auto flex flex-col items-end gap-2 max-sm:w-full max-sm:flex-row max-sm:items-center max-sm:justify-between">
                    <p className="text-right font-display text-xl tabular-nums text-ecto">
                      {formatMoney(f.recoveredMinor ?? 0, f.currency)}
                      <span className="block text-[0.65rem] font-sans uppercase tracking-wider text-muted-foreground">recovered</span>
                    </p>
                    {f.defeatedAt && (
                      <Button size="sm" variant="outline" onClick={() => useUi.getState().openCertificate(f.id)} data-testid={`certificate-${f.id}`}>
                        <ScrollText /> Death certificate
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
