"use client";

import Link from "next/link";
import * as React from "react";
import { ExternalLink, FileText, Link2, ScrollText, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { GemIcon } from "@/components/cauldron/gem";
import { StatementImport } from "@/components/evidence/statement-import";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { NativeSelect } from "@/components/shared/field";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { gemsFor } from "@/lib/cauldron/gems";
import type { Evidence } from "@/lib/domain/types";
import { formatDate } from "@/lib/engine";
import { evidenceUrl } from "@/lib/evidence/storage";
import { useHouse } from "@/lib/repo/house-provider";
import { useUi } from "@/lib/ui-store";

export default function EvidencePage() {
  const { snapshot, apply } = useHouse();
  const pick = useUi((s) => s.requestEvidencePick);
  const [toDelete, setToDelete] = React.useState<Evidence | null>(null);
  const sorted = [...snapshot.evidence].sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt));
  const loose = sorted.filter((e) => !e.possessionId).length;

  const open = async (e: Evidence) => {
    const url = await evidenceUrl(e.url);
    if (url) window.open(url, "_blank", "noopener,noreferrer");
    else toast("The original file is not available.", { description: "In the demo, files only live in this browser session." });
  };

  return (
    <>
      <PageHeader
        kicker="Receipts, contracts and scans"
        title="Evidence"
        description="Proof is what lets the Dungeon decide which wards are real and which exorcisms are safe."
        actions={
          <Button onClick={pick}>
            <ScrollText /> Read a document
          </Button>
        }
      />

      <button
        type="button"
        onClick={pick}
        className="mb-6 flex w-full flex-col items-center gap-1 rounded-lg border border-dashed border-border px-6 py-8 text-center text-sm text-muted-foreground transition hover:border-ecto/60 hover:bg-accent/40"
      >
        <span className="font-display text-base tracking-wide text-foreground">Drag a receipt anywhere onto this page</span>
        <span>or click to choose a file. The cauldron reads images and PDFs.</span>
      </button>

      <div className="mb-8">
        <StatementImport />
      </div>

      <h2 className="mb-3 font-display text-lg tracking-wide">
        On file <span className="text-sm text-muted-foreground">({sorted.length}{loose ? `, ${loose} not linked yet` : ""})</span>
      </h2>

      {sorted.length === 0 ? (
        <EmptyState creature="relic" title="No evidence yet" body="Drop a receipt into the cauldron. It reads the details and keeps the file as proof." action={<Button onClick={pick}>Read a document</Button>} />
      ) : (
        <ul className="grid gap-3" data-testid="evidence-list">
          {sorted.map((e) => {
            const owner = snapshot.possessions.find((p) => p.id === e.possessionId);
            const gems = gemsFor(e.extracted, snapshot.house.currency);
            return (
              <li key={e.id}>
                <Card data-testid={`evidence-${e.id}`}>
                  <CardContent className="space-y-2">
                    <div className="flex flex-wrap items-start gap-3">
                      <FileText className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
                      <div className="min-w-0 flex-1">
                        <p className="font-medium">{e.title}</p>
                        <p className="text-xs text-muted-foreground">
                          {e.fileName} · added {formatDate(e.uploadedAt)}
                        </p>
                      </div>
                      <div className="flex gap-1">
                        <Button size="sm" variant="outline" onClick={() => void open(e)}>
                          Open file <ExternalLink />
                        </Button>
                        <Button size="icon-sm" variant="ghost" aria-label={`Delete ${e.title}`} onClick={() => setToDelete(e)}>
                          <Trash2 />
                        </Button>
                      </div>
                    </div>

                    {gems.length > 0 && (
                      <ul className="flex flex-wrap gap-1.5" aria-label="Details found">
                        {gems.map((g) => (
                          <li key={g.key} className="flex items-center gap-1.5 rounded-full border border-border bg-background py-0.5 pl-1 pr-2.5 text-xs">
                            <GemIcon tone={g.tone} className="size-4" />
                            <span className="text-muted-foreground">{g.label}</span> {g.value}
                          </li>
                        ))}
                      </ul>
                    )}

                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <Link2 className="size-4 text-muted-foreground" />
                      {owner ? (
                        <>
                          Proof for{" "}
                          <Link href={owner.kind === "feeder" ? `/feeders#${owner.id}` : `/wards#${owner.id}`} className="underline underline-offset-2">
                            {owner.name}
                          </Link>
                        </>
                      ) : (
                        <>
                          <span className="text-ember">Not linked.</span>
                          <label className="sr-only" htmlFor={`link-${e.id}`}>
                            Link {e.title} to a possession
                          </label>
                          <NativeSelect
                            id={`link-${e.id}`}
                            className="h-7 w-56"
                            value=""
                            onChange={(ev) => ev.target.value && void apply({ type: "evidence.link", evidenceId: e.id, possessionId: ev.target.value })}
                          >
                            <option value="">Link to…</option>
                            {snapshot.possessions
                              .filter((p) => p.status === "active")
                              .map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name}
                                </option>
                              ))}
                          </NativeSelect>
                        </>
                      )}
                    </div>
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        title="Remove this evidence?"
        description="The record is removed from the House. A feeder that relied on it may no longer be judged safe to exorcise."
        confirmLabel="Remove"
        destructive
        onConfirm={async () => {
          if (toDelete) await apply({ type: "evidence.delete", id: toDelete.id });
          setToDelete(null);
        }}
      />
    </>
  );
}
