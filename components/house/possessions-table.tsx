"use client";

import { Pencil, Trash2 } from "lucide-react";
import * as React from "react";
import { Creature } from "@/components/art/creature";
import { EmptyState } from "@/components/shared/empty-state";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Possession } from "@/lib/domain/types";
import { creatureFor, KIND_LABEL, SUBTYPE_LABEL, summarize, TONE_CLASS } from "@/lib/presentation";
import { usageContext } from "@/lib/engine";
import { useHouse } from "@/lib/repo/house-provider";
import { toast } from "sonner";
import { usePresences } from "@/components/haunt/presences";
import { captureRemoval } from "@/lib/domain/ops";
import { cue } from "@/lib/haunt/audio";
import { burnAway, dragUnder, motionAllowed } from "@/lib/haunt/effects";
import { useUi } from "@/lib/ui-store";
import { cn } from "@/lib/utils";

type Tab = "all" | "feeder" | "ward" | "license";

export function matchesQuery(p: Possession, q: string): boolean {
  const needle = q.trim().toLowerCase();
  if (!needle) return true;
  return [p.name, p.brand, p.model, p.serial, p.subtype, p.kind, KIND_LABEL[p.kind]]
    .filter(Boolean)
    .some((f) => String(f).toLowerCase().includes(needle));
}

export function PossessionsTable() {
  const { snapshot, now, apply } = useHouse();
  const openSummon = useUi((s) => s.openSummon);
  const openDetails = useUi((s) => s.openDetails);
  const risenId = useUi((s) => s.risenId);
  const [tab, setTab] = React.useState<Tab>("all");
  const [query, setQuery] = React.useState("");
  const [toDelete, setToDelete] = React.useState<Possession | null>(null);

  const rows = snapshot.possessions
    .filter((p) => (tab === "all" ? true : tab === "license" ? p.kind === "license" || p.kind === "relic" : p.kind === tab))
    .filter((p) => matchesQuery(p, query));

  return (
    <section aria-labelledby="possessions-h" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="possessions-h" className="font-display text-lg tracking-wide">
          Possessions
        </h2>
        <Input
          type="search"
          placeholder="Search possessions"
          aria-label="Search possessions"
          className="w-full sm:w-64"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
        <TabsList>
          <TabsTrigger value="all">All</TabsTrigger>
          <TabsTrigger value="feeder">Feeders</TabsTrigger>
          <TabsTrigger value="ward">Wards</TabsTrigger>
          <TabsTrigger value="license">Licenses</TabsTrigger>
        </TabsList>
      </Tabs>

      {rows.length === 0 ? (
        snapshot.possessions.length === 0 ? (
          <EmptyState
            creature="shade"
            title="The House is empty"
            body="Summon your first possession. A subscription, a warranty, a passport. Anything you own or pay for."
            action={<Button onClick={() => openSummon()}>Quick Summon</Button>}
          />
        ) : (
          <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">
            Nothing matches. The House keeps what you have summoned.
          </p>
        )
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card" data-testid="possessions">
          {rows.map((p) => {
            const c = creatureFor(p, now, snapshot);
            const s = summarize(p, now, usageContext(snapshot));
            return (
              <li key={p.id} className="flex items-center gap-3 px-3 py-2.5" data-testid={`possession-${p.id}`} data-risen={risenId === p.id || undefined}>
                <Creature kind={c.kind} state={c.state} className="size-10" />
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => openDetails(p.id)}
                    className={cn("block max-w-full truncate text-left font-medium underline-offset-4 hover:underline focus-visible:underline", p.status !== "active" && "text-muted-foreground")}
                    aria-label={`View details for ${p.name}`}
                  >
                    {p.name}
                  </button>
                  <p className="truncate text-xs text-muted-foreground">
                    {KIND_LABEL[p.kind]} · {SUBTYPE_LABEL[p.subtype] ?? p.subtype}
                  </p>
                </div>
                <div className="hidden text-right sm:block">
                  <p className="text-sm tabular-nums">{s.value}</p>
                  <p className={cn("text-[0.65rem] font-semibold tracking-wider", TONE_CLASS[s.tone])}>{s.status}</p>
                </div>
                <div className="flex gap-0.5">
                  <Button variant="ghost" size="icon-sm" aria-label={`Edit ${p.name}`} onClick={() => openSummon({ editId: p.id })}>
                    <Pencil />
                  </Button>
                  <Button variant="ghost" size="icon-sm" aria-label={`Delete ${p.name}`} onClick={() => setToDelete(p)}>
                    <Trash2 />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={`Banish ${toDelete?.name ?? ""} from the House?`}
        description="This removes it and its linked rituals and rites. To defeat a feeder and keep the record, exorcise it from the Dungeon instead."
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          if (!toDelete) return;
          const target = toDelete;
          setToDelete(null);
          const removed = captureRemoval(snapshot, target.id);
          const row = document.querySelector<HTMLElement>(`[data-testid="possession-${target.id}"]`);
          // Feeders are banished: the Exorcist rises and they burn. Things you own are dragged under.
          if (target.kind === "feeder") {
            if (motionAllowed()) {
              usePresences.getState().summon("exorcist", { side: "right" });
              await new Promise((r) => window.setTimeout(r, 650));
            }
            await burnAway(row);
          } else {
            await dragUnder(row);
          }
          const r = await apply({ type: "possession.delete", id: target.id });
          if (r.ok && removed) {
            toast(`${target.name} is gone.`, {
              description: "Changed your mind? It can still claw its way back.",
              duration: 7000,
              action: {
                label: "Undo",
                onClick: async () => {
                  const back = await apply({ type: "possession.restore", removed });
                  if (!back.ok) return;
                  cue.claw();
                  useUi.getState().setRisenId(target.id);
                  window.setTimeout(() => useUi.getState().setRisenId(null), 1800);
                },
              },
            });
          }
        }}
      />
    </section>
  );
}
