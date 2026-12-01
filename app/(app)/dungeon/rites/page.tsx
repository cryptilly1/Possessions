"use client";

import Link from "next/link";
import * as React from "react";
import { ArrowLeft } from "lucide-react";
import { PracticeExorcism } from "@/components/exorcist/practice-exorcism";
import { FillPage } from "@/components/shared/fill-page";
import { RiteCard } from "@/components/rites/rite-card";
import { PageHeader } from "@/components/shared/page-header";
import { Button, buttonVariants } from "@/components/ui/button";
import type { RiteStatus } from "@/lib/domain/types";
import { useHouse } from "@/lib/repo/house-provider";
import { cn } from "@/lib/utils";

const COLUMNS: { status: RiteStatus; title: string; hint: string }[] = [
  { status: "todo", title: "Todo", hint: "Proposed. Waiting for your verdict." },
  { status: "doing", title: "Doing", hint: "Approved. The agent is preparing." },
  { status: "review", title: "Review", hint: "Prepared. Only you can finish it." },
  { status: "done", title: "Done", hint: "Completed." },
];

export default function RitesPage() {
  const { snapshot } = useHouse();
  const [showRejected, setShowRejected] = React.useState(false);
  const rejected = snapshot.rites.filter((r) => r.status === "rejected");

  const columns = showRejected ? [...COLUMNS, { status: "rejected" as RiteStatus, title: "Rejected", hint: "Turned down. You can reconsider." }] : COLUMNS;
  return (
    <FillPage>
      <PageHeader
        kicker="Human-gated actions"
        title="Rites board"
        description="Agents propose and prepare. High-risk rites, like executing an exorcism or submitting a claim, stay locked until you complete them."
        actions={
          <>
            {rejected.length > 0 && (
              <Button variant="ghost" size="sm" onClick={() => setShowRejected((v) => !v)} aria-pressed={showRejected}>
                Rejected ({rejected.length})
              </Button>
            )}
            <Link href="/dungeon" className={cn(buttonVariants({ variant: "outline" }))}>
              <ArrowLeft /> The Dungeon
            </Link>
          </>
        }
      />
      <div className="mb-4 shrink-0">
        <PracticeExorcism />
      </div>
      {/* Only the cards move. Each column scrolls on its own on a wide screen; narrower, the board scrolls as one. */}
      <div className={cn("grid gap-4 md:min-h-0 md:flex-1 md:grid-cols-2 md:overflow-y-auto xl:overflow-visible", showRejected ? "xl:grid-cols-5" : "xl:grid-cols-4")}>
        {columns.map((col) => {
          const items = snapshot.rites.filter((r) => r.status === col.status);
          return (
            <section key={col.status} aria-label={col.title} className="flex flex-col gap-3 xl:min-h-0" data-testid={`column-${col.status}`}>
              <div className="shrink-0">
                <h2 className="text-xs font-semibold uppercase tracking-[0.22em]">
                  {col.title} <span className="tabular-nums text-muted-foreground">({items.length})</span>
                </h2>
                <p className="text-xs text-muted-foreground">{col.hint}</p>
              </div>
              <div className="space-y-3 xl:min-h-0 xl:flex-1 xl:overflow-y-auto xl:overscroll-contain xl:pb-24 xl:pr-1 rites-column">
                {items.length === 0 && <p className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">Empty</p>}
                {items.map((r) => (
                  <RiteCard key={r.id} rite={r} />
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </FillPage>
  );
}
