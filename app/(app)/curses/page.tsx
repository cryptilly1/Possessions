"use client";

import { ExternalLink } from "lucide-react";
import { Creature } from "@/components/art/creature";
import { CurseScanner } from "@/components/curses/curse-scanner";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { formatDate } from "@/lib/engine";
import { useHouse } from "@/lib/repo/house-provider";
import { useUi } from "@/lib/ui-store";

export default function CursesPage() {
  const { snapshot, apply } = useHouse();
  const openConfessor = useUi((s) => s.openConfessor);
  const active = snapshot.curses.filter((c) => c.status === "active");
  const past = snapshot.curses.filter((c) => c.status !== "active");

  return (
    <>
      <PageHeader
        kicker="Product recalls matched to your things"
        title="Curses"
        description="Curses are never created by hand. The Dungeon matches official safety recalls against what you own."
        actions={<CurseScanner />}
      />

      {active.length === 0 ? (
        <EmptyState
          creature="hex"
          title="No curses detected"
          body="Nothing you own matches a recall. Add model and brand details to your wards so the Dungeon can check them."
        />
      ) : (
        <ul className="grid gap-3">
          {active.map((c) => {
            const owner = snapshot.possessions.find((p) => p.id === c.possessionId);
            return (
              <li key={c.id} id={c.id}>
                <Card className="border-spectre/40 glow-spectre target:border-spectre">
                  <CardContent className="flex flex-wrap items-start gap-4">
                    <Creature kind="hex" state="cursed" className="size-16" title="Cursed object" />
                    <div className="min-w-0 flex-1 space-y-2">
                      <p className="text-[0.65rem] font-semibold uppercase tracking-[0.22em] text-spectre">Cursed object detected</p>
                      <h2 className="font-display text-xl tracking-wide">{owner?.name ?? c.title}</h2>
                      <p className="text-sm">{c.hazard}</p>
                      {c.remedy && (
                        <p className="rounded-md border border-border bg-muted/40 px-3 py-2 text-sm">
                          <span className="font-semibold">What to do:</span> {c.remedy}
                        </p>
                      )}
                      <p className="text-xs text-muted-foreground">
                        Recall #{c.recallNumber}
                        {c.recallDate ? ` · announced ${formatDate(c.recallDate)}` : ""} · matched {formatDate(c.matchedAt)}
                      </p>
                    </div>
                    <div className="flex flex-col gap-2">
                      {c.url && (
                        <a href={c.url} target="_blank" rel="noopener noreferrer" className="inline-flex">
                          <Button variant="outline" size="sm" tabIndex={-1}>
                            Official notice <ExternalLink />
                          </Button>
                        </a>
                      )}
                      <Button variant="outline" size="sm" onClick={() => openConfessor(`Explain the recall on ${owner?.name ?? c.title} and what I should do.`)}>
                        Ask the Confessor
                      </Button>
                      <Button variant="destructive" size="sm" onClick={() => useUi.getState().openClaim(c.possessionId)} data-testid={`claim-${c.id}`}>
                        Prepare the claim
                      </Button>
                      <Button size="sm" onClick={() => void apply({ type: "curse.setStatus", id: c.id, status: "resolved" })}>
                        Mark resolved
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => void apply({ type: "curse.setStatus", id: c.id, status: "dismissed" })}>
                        Not mine
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      {past.length > 0 && (
        <section className="mt-8 space-y-2" aria-labelledby="lifted">
          <h2 id="lifted" className="text-xs font-semibold uppercase tracking-[0.22em] text-muted-foreground">Lifted curses</h2>
          <ul className="divide-y divide-border rounded-lg border border-border">
            {past.map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                <span>
                  {c.title} <span className="text-muted-foreground">· {c.status}</span>
                </span>
                <Button variant="ghost" size="sm" onClick={() => void apply({ type: "curse.setStatus", id: c.id, status: "active" })}>
                  Reopen
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
