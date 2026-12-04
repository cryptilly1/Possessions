"use client";

import * as React from "react";
import { Eye, FileSpreadsheet, Mail, Puzzle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetTitle } from "@/components/ui/sheet";
import type { Haunt } from "@/lib/domain/types";
import { formatDate, formatMoney } from "@/lib/engine";
import { cn } from "@/lib/utils";

export const SOURCE = {
  extension: { label: "Browser haunt", icon: Puzzle },
  seance: { label: "Séance", icon: Mail },
  import: { label: "Statement", icon: FileSpreadsheet },
} as const;

/** What happens after the user acts, per source. Said plainly so nothing is a surprise. */
const NEXT: Record<Haunt["source"], string> = {
  extension: "Seen on a checkout page. Welcoming it opens a form to check the price and dates before it becomes a feeder.",
  seance: "Found in your mailbox. Only the facts listed here were kept, not the mail itself. Welcoming it opens the form to check it.",
  import: "Found in a statement you uploaded. Welcoming it opens the form to check the charge before it becomes a feeder.",
};

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[0.65rem] uppercase tracking-[0.16em] text-muted-foreground">{label}</dt>
      <dd className="break-words tabular-nums">{children}</dd>
    </div>
  );
}

export interface HauntDrawerProps {
  haunt: Haunt;
  currency: string;
  onWelcome: () => void;
  onBanish: () => void;
  onClose: () => void;
}

/** One haunt, opened from its card. Shows the facts so the user can check it before welcoming or banishing it. */
export function HauntDrawer({ haunt: h, currency, onWelcome, onBanish, onClose }: HauntDrawerProps) {
  const src = SOURCE[h.source];
  const money = h.amountMinor ? formatMoney(h.amountMinor, h.currency ?? currency) : "Not known";

  return (
    <Sheet open onOpenChange={(o) => !o && onClose()}>
      <SheetContent side="right" className="gap-0 overflow-hidden border p-0 data-[side=right]:sm:max-w-md" data-testid="haunt-drawer">
        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          <div className="space-y-2 pr-8">
            <SheetTitle className="font-display text-lg tracking-wide sm:text-xl">{h.vendor ?? h.title}</SheetTitle>
            <SheetDescription className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="gap-1 text-[0.62rem] uppercase tracking-wider">
                <src.icon className="size-3" /> {src.label}
              </Badge>
              {h.title !== (h.vendor ?? h.title) && <span>{h.title}</span>}
            </SheetDescription>
          </div>

          <p role="status" data-testid="haunt-status" className="rounded-md border border-border bg-muted px-3 py-2 text-sm text-foreground">
            {NEXT[h.source]}
          </p>

          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            <Fact label="Amount">
              {money}
              {h.cycle ? ` · ${h.cycle}` : ""}
            </Fact>
            <Fact label="Detected">{formatDate(h.detectedAt)}</Fact>
            <Fact label="Source">{h.sourceRef ?? src.label}</Fact>
            <Fact label="Status">Waiting for you</Fact>
          </dl>

          {h.notes && h.notes.length > 0 && (
            <div className="space-y-1">
              <p className="text-[0.65rem] uppercase tracking-[0.16em] text-muted-foreground">Facts kept for this review</p>
              <ul className="list-inside list-disc space-y-1 text-sm">
                {h.notes.map((n, i) => (
                  <li key={i} className="break-words">
                    {n}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <SheetFooter className={cn("flex-row flex-wrap items-center justify-end gap-2 border-t border-border p-4")}>
          <Button variant="ghost" onClick={onBanish} data-testid="haunt-drawer-banish">
            Banish
          </Button>
          <Button onClick={onWelcome} data-testid="haunt-drawer-welcome">
            <Eye /> Welcome it
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
