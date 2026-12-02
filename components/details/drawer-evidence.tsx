"use client";
import * as React from "react";
import { toast } from "sonner";
import { FileText, Link2, Loader2, Paperclip } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Evidence, HouseSnapshot, Possession } from "@/lib/domain/types";
import { formatDate } from "@/lib/engine";
import { evidenceUrl, storeEvidenceFile } from "@/lib/evidence/storage";
import { useHouse } from "@/lib/repo/house-provider";

const ACCEPT = "image/*,application/pdf,.pdf,.txt,.eml";

/**
 * The receipts, warranty cards and letters behind one possession. Attach a file straight to it, or link a
 * document that is already in the House but not filed against anything yet.
 */
export function DrawerEvidence({ p, snapshot, evidence }: { p: Possession; snapshot: HouseSnapshot; evidence: Evidence[] }) {
  const { apply } = useHouse();
  const input = React.useRef<HTMLInputElement>(null);
  const [busy, setBusy] = React.useState(false);
  const loose = snapshot.evidence.filter((e) => !e.possessionId);

  const attach = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    let added = 0;
    try {
      for (const file of Array.from(files)) {
        const url = await storeEvidenceFile(file, snapshot.house.id);
        const r = await apply({
          type: "evidence.add",
          evidence: {
            title: `${p.name}: ${file.name.replace(/\.\w+$/, "")}`,
            fileName: file.name,
            mime: file.type || "application/octet-stream",
            possessionId: p.id,
            url,
          },
        });
        if (!r.ok) break; // the House already said why (e.g. the plan's document limit)
        added++;
      }
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
    if (added) toast.success(added === 1 ? "Evidence filed" : `${added} pieces of evidence filed`, { description: `Kept with ${p.name}.` });
  };

  const link = async (evidenceId: string) => {
    const r = await apply({ type: "evidence.link", evidenceId, possessionId: p.id });
    if (r.ok) toast.success("Evidence linked", { description: `Kept with ${p.name}.` });
  };

  const open = async (e: Evidence) => {
    if (e.url?.startsWith("blob:") || e.url?.startsWith("http")) {
      window.open(e.url, "_blank", "noopener,noreferrer");
      return;
    }
    // Stored files need a short-lived signed link. Open the tab during the click so it is not blocked,
    // then send it to the link once it is ready.
    const tab = window.open("", "_blank");
    if (tab) tab.opener = null;
    const href = await evidenceUrl(e.url);
    if (!href) {
      tab?.close();
      toast.error("That file could not be opened.");
      return;
    }
    if (tab) tab.location.href = href;
    else window.open(href, "_blank", "noopener");
  };

  return (
    <div className="space-y-3" data-testid="drawer-evidence">
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={input}
          type="file"
          accept={ACCEPT}
          multiple
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          data-testid="drawer-evidence-file"
          onChange={(e) => void attach(e.target.files)}
        />
        <Button size="sm" onClick={() => input.current?.click()} disabled={busy} data-testid="drawer-evidence-add">
          {busy ? <Loader2 className="animate-spin" /> : <Paperclip />} Add evidence
        </Button>
        {loose.length > 0 && (
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Link2 className="size-3.5" aria-hidden />
            <span className="sr-only">Link a document already in the House</span>
            <select
              className="h-8 max-w-[14rem] rounded-md border border-border bg-background px-2 text-xs text-foreground"
              value=""
              onChange={(e) => e.target.value && void link(e.target.value)}
              data-testid="drawer-evidence-link"
            >
              <option value="">Or link one already in the House…</option>
              {loose.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.title}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <p className="text-xs text-muted-foreground">Receipts, warranty cards, letters: photos or PDFs. They stay with {p.name} and count toward claims.</p>

      {evidence.length === 0 ? (
        <p className="text-sm text-muted-foreground">No evidence yet. You can also drop a receipt anywhere to feed the Cauldron, and the House will file it.</p>
      ) : (
        <ul className="divide-y divide-border rounded-md border border-border">
          {evidence.map((e) => (
            <li key={e.id} className="flex items-center gap-3 px-3 py-2.5 text-sm">
              <FileText className="size-4 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <p className="truncate">{e.title}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {e.fileName} · {formatDate(e.uploadedAt)}
                </p>
              </div>
              {e.url && (
                <button type="button" onClick={() => void open(e)} className="shrink-0 text-xs text-blood underline-offset-4 hover:underline">
                  Open
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
