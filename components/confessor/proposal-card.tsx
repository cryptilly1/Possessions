"use client";

import Link from "next/link";
import * as React from "react";
import { BellPlus, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { HouseOp } from "@/lib/domain/ops";
import type { Navigation, Proposal } from "@/lib/confessor/toolkit";
import { useHouseContext } from "@/lib/repo/house-provider";
import { useUi } from "@/lib/ui-store";
import { cn } from "@/lib/utils";

type State = "pending" | "saving" | "confirmed" | "declined";

const OFFSETS = [1, 3, 7] as const;

/**
 * Confirm-before-save. The Confessor only ever proposes. Nothing is written until the human presses Confirm.
 */
export function ProposalCard({ proposal }: { proposal: Proposal }) {
  const { apply, now, snapshot } = useHouseContext();
  const [state, setState] = React.useState<State>("pending");
  const [createdId, setCreatedId] = React.useState<string | null>(null);
  const [offered, setOffered] = React.useState<number | "custom" | null>(null);
  const [custom, setCustom] = React.useState("");

  const confirm = async () => {
    setState("saving");
    const r = await apply(proposal.op as HouseOp);
    if (!r.ok) return setState("pending");
    const created = r.events.find((e) => e.type === "possession.created");
    setCreatedId(created && created.type === "possession.created" ? created.possessionId : null);
    setState("confirmed");
  };

  const created = createdId ? snapshot?.possessions.find((p) => p.id === createdId) : undefined;
  const targetDate = created
    ? created.kind === "feeder"
      ? created.nextRenewalAt
      : "expiresAt" in created
        ? created.expiresAt
        : undefined
    : undefined;

  const setRitual = async (daysBefore: number) => {
    if (!created) return;
    const base = targetDate ? new Date(targetDate) : new Date(now.getTime() + 30 * 86_400_000);
    let due = new Date(base.getTime() - daysBefore * 86_400_000);
    if (due.getTime() < now.getTime()) due = new Date(now.getTime() + 3_600_000);
    setOffered(daysBefore);
    await apply({
      type: "ritual.create",
      label: created.kind === "feeder" ? `Renewal of ${created.name}` : `${created.name} needs attention`,
      dueAt: due.toISOString(),
      category: created.kind === "feeder" ? "money" : created.kind === "ward" ? "safety" : "compliance",
      possessionId: created.id,
    });
  };

  return (
    <div className="mt-2 rounded-lg border border-spectre/40 bg-spectre/5 p-3 text-sm" data-testid="proposal-card">
      <p className="text-[0.65rem] font-semibold uppercase tracking-[0.2em] text-spectre">
        {state === "confirmed" ? "Summoned" : "Proposed. Nothing saved yet."}
      </p>
      <p className="mt-1 font-medium">{proposal.summary}</p>

      {state === "pending" || state === "saving" ? (
        <div className="mt-2 flex gap-2">
          <Button size="sm" onClick={() => void confirm()} disabled={state === "saving"}>
            <Check /> Confirm
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setState("declined")}>
            <X /> Not now
          </Button>
        </div>
      ) : state === "declined" ? (
        <p className="mt-1 text-xs text-muted-foreground">Left alone. Nothing was saved.</p>
      ) : (
        <div className="mt-2 space-y-2">
          <p className="text-xs text-ecto">Saved to the House.</p>
          {created && offered === null && (
            <div>
              <p className="mb-1 flex items-center gap-1 text-xs text-muted-foreground">
                <BellPlus className="size-3.5" /> Set a ritual {targetDate ? "before it ends" : "to check on it"}?
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                {OFFSETS.map((d) => (
                  <Button key={d} size="sm" variant="outline" onClick={() => void setRitual(d)}>
                    {d} day{d === 1 ? "" : "s"}
                  </Button>
                ))}
                <form
                  className="flex items-center gap-1"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const n = Number(custom);
                    if (Number.isInteger(n) && n > 0 && n < 400) void setRitual(n);
                  }}
                >
                  <input
                    value={custom}
                    onChange={(e) => setCustom(e.target.value.replace(/\D/g, ""))}
                    inputMode="numeric"
                    placeholder="Custom"
                    aria-label="Custom days before"
                    className="h-7 w-16 rounded-md border border-input bg-transparent px-2 text-xs"
                  />
                  <Button size="sm" variant="ghost" type="submit">
                    Set
                  </Button>
                </form>
              </div>
            </div>
          )}
          {offered !== null && <p className="text-xs text-muted-foreground">Ritual set for {offered} day{offered === 1 ? "" : "s"} before.</p>}
        </div>
      )}
    </div>
  );
}

export function NavigateButton({ nav, className }: { nav: Navigation; className?: string }) {
  const closeConfessor = useUi((s) => s.closeConfessor);
  return (
    <Link
      href={nav.href}
      onClick={() => closeConfessor()}
      className={cn(
        "inline-flex h-7 items-center rounded-md border border-border bg-background px-2.5 text-xs font-medium transition hover:bg-accent",
        className,
      )}
    >
      {nav.label.replace(/^\w/, (c) => c.toUpperCase())} →
    </Link>
  );
}
