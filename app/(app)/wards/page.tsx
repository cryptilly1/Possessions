"use client";

import { Paperclip, Pencil } from "lucide-react";
import { Creature } from "@/components/art/creature";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { expiryStatus, formatDate, usageContext, wardStatus } from "@/lib/engine";
import type { License, Possession, Relic, Ward } from "@/lib/domain/types";
import { creatureFor, SUBTYPE_LABEL, summarize, TONE_CLASS } from "@/lib/presentation";
import { useHouse } from "@/lib/repo/house-provider";
import { openOnCardClick, useUi } from "@/lib/ui-store";
import { cn } from "@/lib/utils";

export default function WardsPage() {
  const { snapshot, now } = useHouse();
  const openSummon = useUi((s) => s.openSummon);
  const openDetails = useUi((s) => s.openDetails);
  const wards = snapshot.possessions.filter((p): p is Ward => p.kind === "ward");
  const seals = snapshot.possessions.filter((p): p is License | Relic => p.kind === "license" || p.kind === "relic");

  const order = (a: Possession, b: Possession) => {
    const da = "expiresAt" in a && a.expiresAt ? Date.parse(a.expiresAt) : Infinity;
    const db = "expiresAt" in b && b.expiresAt ? Date.parse(b.expiresAt) : Infinity;
    return da - db;
  };

  const Row = ({ p }: { p: Ward | License | Relic }) => {
    const c = creatureFor(p, now, snapshot);
    const s = summarize(p, now, usageContext(snapshot));
    const evidence = snapshot.evidence.filter((e) => e.possessionId === p.id).length;
    const detail =
      p.kind === "ward"
        ? wardStatus(p, now).message
        : (() => {
            const st = expiryStatus(p, now);
            return st.state === "none" ? "No expiry date." : `Expires ${formatDate(p.expiresAt!)}.`;
          })();
    return (
      <li id={p.id} data-possession-card={p.id}>
        <Card className="cursor-pointer transition-colors target:border-ecto/70 hover:border-ecto/40" onClick={openOnCardClick(() => openDetails(p.id))}>
          <CardContent className="flex flex-wrap items-center gap-4">
            <Creature kind={c.kind} state={c.state} className="size-14" title={`${p.name}, ${c.state}`} />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-lg tracking-wide">
                  <button type="button" onClick={() => openDetails(p.id)} className="text-left underline-offset-4 hover:underline focus-visible:underline">
                    {p.name}
                  </button>
                </h2>
                <Badge variant="outline" className={cn("text-[0.62rem] tracking-wider", TONE_CLASS[s.tone])}>
                  {s.status}
                </Badge>
              </div>
              <p className="text-sm text-muted-foreground">
                {SUBTYPE_LABEL[p.subtype] ?? p.subtype}
                {p.kind === "ward" && p.provider ? ` · ${p.provider}` : ""} · {detail}
              </p>
              <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                <Paperclip className="size-3" /> {evidence} piece{evidence === 1 ? "" : "s"} of evidence
                {p.kind === "ward" && p.serial ? ` · Serial ${p.serial}` : ""}
              </p>
            </div>
            <Button variant="outline" size="sm" onClick={() => openSummon({ editId: p.id })}>
              <Pencil /> Edit
            </Button>
          </CardContent>
        </Card>
      </li>
    );
  };

  return (
    <>
      <PageHeader
        kicker="Warranties, licenses and coverage"
        title="Wards"
        description="Protection that keeps you safe, until the day it does not."
        actions={
          <>
            <Button variant="outline" onClick={() => openSummon({ kind: "license" })}>
              Add a license
            </Button>
            <Button onClick={() => openSummon({ kind: "ward" })}>Summon a ward</Button>
          </>
        }
      />

      {wards.length + seals.length === 0 ? (
        <EmptyState
          creature="sentinel"
          title="Nothing is guarding you"
          body="Add a warranty, a passport or an insurance policy so the House can warn you before it fades."
          action={<Button onClick={() => openSummon({ kind: "ward" })}>Summon a ward</Button>}
        />
      ) : (
        <div className="space-y-8">
          {wards.length > 0 && (
            <section aria-labelledby="w-h" className="space-y-3">
              <h2 id="w-h" className="text-xs font-semibold uppercase tracking-[0.22em] text-muted-foreground">Coverage</h2>
              <ul className="grid gap-3">{[...wards].sort(order).map((p) => <Row key={p.id} p={p} />)}</ul>
            </section>
          )}
          {seals.length > 0 && (
            <section aria-labelledby="s-h" className="space-y-3">
              <h2 id="s-h" className="text-xs font-semibold uppercase tracking-[0.22em] text-muted-foreground">Licenses, seals and documents</h2>
              <ul className="grid gap-3">{[...seals].sort(order).map((p) => <Row key={p.id} p={p} />)}</ul>
            </section>
          )}
        </div>
      )}
    </>
  );
}
