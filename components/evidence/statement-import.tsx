"use client";

import Link from "next/link";
import * as React from "react";
import { FileSpreadsheet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { analyzeStatement, type RecurringCandidate } from "@/lib/evidence/csv";
import { formatMoney } from "@/lib/engine";
import { useHouse } from "@/lib/repo/house-provider";

const MAX_CSV_BYTES = 2_000_000;

/** A statement is read in the browser and never uploaded. Recurring charges become Haunts for review. */
export function StatementImport() {
  const { snapshot, apply } = useHouse();
  const currency = snapshot.house.currency;
  const [candidates, setCandidates] = React.useState<RecurringCandidate[] | null>(null);
  const [picked, setPicked] = React.useState<Set<string>>(new Set());
  const [note, setNote] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);

  const owned = (vendor: string) => {
    const v = vendor.toLowerCase();
    return snapshot.possessions.some((p) => p.status === "active" && (p.name.toLowerCase().includes(v) || v.includes(p.name.toLowerCase().split(" ")[0])));
  };
  const queued = (vendor: string) => snapshot.haunts.some((h) => h.status === "pending" && h.vendor?.toLowerCase() === vendor.toLowerCase());

  const onFile = async (file: File) => {
    setNote(null);
    setCandidates(null);
    if (file.size > MAX_CSV_BYTES) return setNote("That file is too large. Export a shorter date range.");
    const r = analyzeStatement(await file.text());
    if (r.error) return setNote(r.error);
    const list = r.candidates;
    setCandidates(list);
    setPicked(new Set(list.filter((c) => !owned(c.vendor) && !queued(c.vendor)).map((c) => c.vendor)));
    setNote(
      list.length
        ? `Read ${r.charges.length} charges${r.skipped ? ` and skipped ${r.skipped} credits or unreadable rows` : ""}.`
        : `Read ${r.charges.length} charges but none repeat on a regular schedule.`,
    );
  };

  const send = async () => {
    const chosen = (candidates ?? []).filter((c) => picked.has(c.vendor));
    if (!chosen.length) return;
    setBusy(true);
    try {
      const r = await apply({
        type: "haunt.add",
        haunts: chosen.map((c) => ({
          source: "import" as const,
          title: `${c.vendor}: ${c.occurrences} charges found`,
          vendor: c.vendor,
          amountMinor: c.amountMinor,
          currency,
          cycle: c.cycle,
          suggestedKind: "feeder" as const,
          sourceRef: c.sample,
        })),
      });
      if (r.ok) {
        toast.success(`${chosen.length} haunt${chosen.length === 1 ? "" : "s"} await judgment`);
        setCandidates(null);
        setPicked(new Set());
        setNote(null);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 font-display text-lg tracking-wide">
              <FileSpreadsheet className="size-5 text-ember" /> Find feeders in a statement
            </h2>
            <p className="text-sm text-muted-foreground">Upload a bank or card CSV. It is read in your browser and never leaves it. Charges that repeat become haunts.</p>
          </div>
          <label className="inline-flex cursor-pointer items-center rounded-lg border border-border px-3 py-1.5 text-sm transition hover:bg-accent focus-within:ring-3 focus-within:ring-ring/50">
            Choose a CSV
            <input
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              data-testid="statement-input"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void onFile(f);
                e.target.value = "";
              }}
            />
          </label>
        </div>

        {note && (
          <p role="status" className="text-sm text-muted-foreground">
            {note}
          </p>
        )}

        {candidates && candidates.length > 0 && (
          <>
            <ul className="divide-y divide-border rounded-lg border border-border" data-testid="statement-candidates">
              {candidates.map((c) => {
                const skip = owned(c.vendor) || queued(c.vendor);
                return (
                  <li key={c.vendor} className="flex items-center gap-3 px-3 py-2 text-sm">
                    <input
                      type="checkbox"
                      id={`cand-${c.vendor}`}
                      checked={picked.has(c.vendor)}
                      disabled={skip}
                      onChange={(e) =>
                        setPicked((p) => {
                          const n = new Set(p);
                          if (e.target.checked) n.add(c.vendor);
                          else n.delete(c.vendor);
                          return n;
                        })
                      }
                      className="size-4 accent-[var(--blood)]"
                    />
                    <label htmlFor={`cand-${c.vendor}`} className="flex-1">
                      <span className="font-medium">{c.vendor}</span>
                      <span className="block text-xs text-muted-foreground">
                        {c.occurrences} charges, {c.cycle}
                        {skip ? (owned(c.vendor) ? " · already in the House" : " · already waiting as a haunt") : ""}
                      </span>
                    </label>
                    <span className="tabular-nums">{formatMoney(c.amountMinor, currency)}</span>
                  </li>
                );
              })}
            </ul>
            <div className="flex items-center justify-end gap-2">
              <Link href="/haunts" className="text-xs text-muted-foreground underline underline-offset-2">
                Open haunts
              </Link>
              <Button onClick={() => void send()} disabled={busy || picked.size === 0}>
                Send {picked.size} to Haunts
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
