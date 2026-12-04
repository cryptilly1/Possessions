"use client";

import Link from "next/link";
import * as React from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import type { HeldPlan } from "@/lib/domain/known-vendor";
import { formatMoney } from "@/lib/engine";
import type { SeanceCandidate, Signal } from "@/lib/seance/classify";
import { cn } from "@/lib/utils";

/** Where a find stands against what the House already holds. */
export type Standing =
  | { kind: "free" }
  | { kind: "owned"; by: string }
  | { kind: "possible"; held: HeldPlan[] }
  | { kind: "queued" }
  | { kind: "other"; held: HeldPlan[] };

const SIGNAL_WORD: Record<Signal, string> = {
  receipt: "receipt",
  renewal: "renewal notice",
  trial: "free trial ending",
  price_change: "price change",
};

const heldText = (held: HeldPlan[], currency: string) =>
  held.map((h) => `${h.name} at ${formatMoney(h.amountMinor, h.currency || currency)} ${h.cycle}`).join(", ");

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[0.65rem] uppercase tracking-[0.16em] text-muted-foreground">{label}</dt>
      <dd className="break-words tabular-nums">{children}</dd>
    </div>
  );
}

export interface FindDrawerProps {
  find: SeanceCandidate;
  standing: Standing;
  /** Selected to go to Haunts right now. */
  included: boolean;
  /** The user chose to add a plan the House already holds. */
  forced: boolean;
  currency: string;
  onInclude: (on: boolean) => void;
  onAddAnyway: () => void;
  onClose: () => void;
}

/** One find, opened from its card. Shows what the mail said and what the House already holds, and lets the user decide. */
export function FindDrawer({ find: c, standing, included, forced, currency, onInclude, onAddAnyway, onClose }: FindDrawerProps) {
  const money = c.amountMinor ? formatMoney(c.amountMinor, c.currency ?? currency) : "Not in the mail";
  const explain = (): string => {
    switch (standing.kind) {
      case "free":
        return "Not in the House yet. Including it sends it to Haunts, where you judge it before it is kept.";
      case "owned":
        return forced
          ? `The House already holds this plan (matched by ${standing.by}). You chose to add it anyway, so it goes to Haunts as a separate plan.`
          : `The House already holds this plan (matched by ${standing.by}), so it cannot be sent again. You can still add it as a separate plan.`;
      case "possible":
        return `The House holds ${heldText(standing.held, currency)}. This mail gives no price, so it cannot be told apart from that plan. Check the receipts before including it.`;
      case "other":
        return `The House holds ${heldText(standing.held, currency)}. This is a different price, so it is offered as another plan.`;
      case "queued":
        return "A haunt for this plan is already waiting in Haunts. Judge it there.";
    }
  };

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="gap-0 overflow-hidden border p-0 data-[side=right]:sm:max-w-md" data-testid="find-drawer">
        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          <div className="space-y-2 pr-8">
            <SheetTitle className="font-display text-lg tracking-wide sm:text-xl">{c.vendor}</SheetTitle>
            <SheetDescription className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className={cn("text-[0.6rem] uppercase tracking-wider", c.confidence === "high" ? "border-ecto/50 text-ecto" : "text-muted-foreground")}>
                {c.confidence} confidence
              </Badge>
              {c.reason}
            </SheetDescription>
          </div>

          <p role="status" data-testid="find-status" className="rounded-md border border-border bg-muted px-3 py-2 text-sm text-foreground">
            {explain()}
          </p>

          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            <Fact label="Amount">
              {money}
              {c.cycle ? ` · ${c.cycle}` : ""}
            </Fact>
            <Fact label="Latest mail">{c.lastSeen.slice(0, 10)}</Fact>
            <Fact label="Messages found">{c.count}</Fact>
            <Fact label="Signals">{c.signals.map((s) => SIGNAL_WORD[s]).join(", ") || "none"}</Fact>
            <Fact label="Receipt numbers">{c.orderRefs.length ? c.orderRefs.join(", ") : "none in the mail"}</Fact>
            <Fact label="Dates">{c.dates.length ? c.dates.join(", ") : "none"}</Fact>
            <Fact label="Mailbox">{c.mailboxes.length ? c.mailboxes.join(", ") : "not recorded"}</Fact>
          </dl>

          <div className="space-y-1">
            <p className="text-[0.65rem] uppercase tracking-[0.16em] text-muted-foreground">Email subject</p>
            {c.subject ? (
              <p className="break-words rounded-md border border-border px-3 py-2 text-sm italic">“{c.subject}”</p>
            ) : (
              <p className="text-xs text-muted-foreground">Subjects are not saved with your House. Scan again to see them.</p>
            )}
            {c.subject && <p className="text-xs text-muted-foreground">Shown as plain text. It is not saved.</p>}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border p-4">
          {standing.kind === "queued" ? (
            <Link href="/haunts" className={cn(buttonLike)}>
              Open haunts
            </Link>
          ) : standing.kind === "owned" && !forced ? (
            <Button variant="outline" onClick={onAddAnyway}>
              Add anyway as a separate plan
            </Button>
          ) : (
            <Button variant={included ? "outline" : "default"} onClick={() => onInclude(!included)} data-testid="find-include">
              {included ? "Leave out of Haunts" : "Include in Haunts"}
            </Button>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

const buttonLike = "inline-flex h-8 items-center rounded-md border border-border px-3 text-sm hover:bg-muted";
