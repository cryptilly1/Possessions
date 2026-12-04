"use client";

import { Download, ExternalLink, Loader2 } from "lucide-react";
import * as React from "react";
import { buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { Evidence } from "@/lib/domain/types";
import { formatDate } from "@/lib/engine";
import { evidenceBlob } from "@/lib/evidence/storage";
import { cn } from "@/lib/utils";

/** Image types that are safe to show and to open on their own. SVG is left out: it can carry scripts. */
const SAFE_IMAGE = /^image\/(png|jpe?g|webp|gif|avif|bmp)$/;
/** Plain text is only ever shown as text, never rendered. */
const TEXT_CAP = 200_000;

export type ViewKind = "pdf" | "image" | "text" | "other";

export function kindOf(mime: string, fileName: string): ViewKind {
  const m = mime.toLowerCase();
  const n = fileName.toLowerCase();
  if (m === "application/pdf" || n.endsWith(".pdf")) return "pdf";
  if (SAFE_IMAGE.test(m)) return "image";
  if (m.startsWith("text/") || m === "message/rfc822" || /\.(txt|eml)$/.test(n)) return "text";
  return "other";
}

const sizeText = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

type Loaded = { state: "loading" } | { state: "error" } | { state: "ready"; url: string; kind: ViewKind; text?: string; size: number };

/**
 * A kept file, shown inside the app. PDFs and images are displayed, text is shown as plain text, anything else
 * can be downloaded. Only PDFs and safe images can be opened on their own in a new tab, so a file can never run
 * scripts at this address.
 */
export function EvidenceViewer({ evidence, onClose }: { evidence: Evidence; onClose: () => void }) {
  const [loaded, setLoaded] = React.useState<Loaded>({ state: "loading" });

  React.useEffect(() => {
    let cancelled = false;
    let made: string | undefined;
    void (async () => {
      const blob = await evidenceBlob(evidence.url);
      if (cancelled) return;
      if (!blob) return setLoaded({ state: "error" });
      const kind = kindOf(evidence.mime || blob.type, evidence.fileName);
      // The type is set from what we decided, not from what the file claims.
      const type = kind === "pdf" ? "application/pdf" : kind === "image" ? (evidence.mime || blob.type).toLowerCase() : kind === "text" ? "text/plain; charset=utf-8" : "application/octet-stream";
      const typed = new Blob([blob], { type });
      const text = kind === "text" ? await typed.slice(0, TEXT_CAP).text() : undefined;
      if (cancelled) return;
      made = URL.createObjectURL(typed);
      setLoaded({ state: "ready", url: made, kind, text, size: blob.size });
    })();
    return () => {
      cancelled = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [evidence.url, evidence.mime, evidence.fileName]);

  const ready = loaded.state === "ready" ? loaded : null;
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="flex h-[85vh] flex-col gap-3 sm:max-w-4xl" data-testid="evidence-viewer">
        <div className="space-y-1 pr-8">
          <DialogTitle className="font-display text-lg tracking-wide">{evidence.title}</DialogTitle>
          <DialogDescription>
            {evidence.fileName} · {formatDate(evidence.uploadedAt)}
            {ready ? ` · ${sizeText(ready.size)}` : ""}
          </DialogDescription>
        </div>

        <div className="min-h-0 flex-1 overflow-auto rounded-md border border-border bg-muted/30">
          {loaded.state === "loading" && (
            <p role="status" className="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" /> Opening the file…
            </p>
          )}
          {loaded.state === "error" && (
            <p role="alert" className="flex h-full items-center justify-center px-6 text-center text-sm text-ember">
              This file could not be opened. It may have been removed, or in the demo it was kept by an older version that could not hold it. Add the receipt again to keep it.
            </p>
          )}
          {ready?.kind === "pdf" && <iframe src={ready.url} title={evidence.fileName} className="size-full" data-testid="evidence-pdf" />}
          {ready?.kind === "image" && (
            // eslint-disable-next-line @next/next/no-img-element -- a blob from this browser, not a remote image
            <img src={ready.url} alt={evidence.title} className="mx-auto max-h-full max-w-full object-contain" data-testid="evidence-image" />
          )}
          {ready?.kind === "text" && (
            <pre className="whitespace-pre-wrap break-words p-4 text-xs" data-testid="evidence-text">
              {ready.text}
            </pre>
          )}
          {ready?.kind === "other" && <p className="flex h-full items-center justify-center px-6 text-center text-sm text-muted-foreground">There is no preview for this kind of file. Download it to open it.</p>}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          {ready && (ready.kind === "pdf" || ready.kind === "image") && (
            <a href={ready.url} target="_blank" rel="noopener noreferrer" className={cn(buttonVariants({ variant: "ghost", size: "sm" }))}>
              Open in a new tab <ExternalLink />
            </a>
          )}
          {ready ? (
            <a href={ready.url} download={evidence.fileName} className={cn(buttonVariants({ size: "sm" }))} data-testid="evidence-download">
              Download <Download />
            </a>
          ) : (
            <span aria-hidden className={cn(buttonVariants({ size: "sm" }), "pointer-events-none opacity-50")}>
              Download <Download />
            </span>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
