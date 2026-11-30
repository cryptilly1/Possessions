"use client";

import Link from "next/link";
import * as React from "react";
import { ArrowLeft } from "lucide-react";
import { PracticeExorcism } from "@/components/exorcist/practice-exorcism";
import { RiteCard } from "@/components/rites/rite-card";
import { PageHeader } from "@/components/shared/page-header";
import { buttonVariants } from "@/components/ui/button";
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

  return (
    <>
      <PageHeader
        kicker="Human-gated actions"
        title="Rites board"
        description="Agents propose and prepare. High-risk rites, like executing an exorcism or submitting a claim, stay locked until you complete them."
        actions={
          <Link href="/dungeon" className={cn(buttonVariants({ variant: "outline" }))}>
            <ArrowLeft /> The Dungeon
          </Link>
        }
      />

      <div className="mb-6">
        <PracticeExorcism />
      </div>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        {COLUMNS.map((col) => {
          const items = snapshot.rites.filter((r) => r.status === col.status);
          return (
            <section key={col.status} aria-label={col.title} className="space-y-3" data-testid={`column-${col.status}`}>
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-[0.22em]">
                  {col.title} <span className="tabular-nums text-muted-foreground">({items.length})</span>
                </h2>
                <p className="text-xs text-muted-foreground">{col.hint}</p>
              </div>
              {items.length === 0 && <p className="rounded-lg border border-dashed border-border p-4 text-center text-xs text-muted-foreground">Empty</p>}
              {items.map((r) => (
                <RiteCard key={r.id} rite={r} />
              ))}
            </section>
          );
        })}
      </div>

      {rejected.length > 0 && (
        <section className="mt-8 space-y-3">
          <button type="button" className="text-xs font-semibold uppercase tracking-[0.22em] text-muted-foreground underline-offset-2 hover:underline" onClick={() => setShowRejected((s) => !s)} aria-expanded={showRejected}>
            Rejected ({rejected.length})
          </button>
          {showRejected && (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              {rejected.map((r) => (
                <RiteCard key={r.id} rite={r} />
              ))}
            </div>
          )}
        </section>
      )}
    </>
  );
}
