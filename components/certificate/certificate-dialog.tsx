"use client";
import * as React from "react";
import { toast } from "sonner";
import { Download, ExternalLink, Link2, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { certificateFileName, downloadBlob, svgToPng } from "@/lib/certificate/export";
import type { Feeder } from "@/lib/domain/types";
import { certificateUrl, deathCertificate, type Certificate } from "@/lib/engine/certificate";
import { useHouse } from "@/lib/repo/house-provider";
import { useUi } from "@/lib/ui-store";
import { CertificateSvg } from "./certificate-svg";

/** Download, copy and share, shared by the dialog and the public page. */
export function CertificateActions({ c, svg, showOpen = true }: { c: Certificate; svg: React.RefObject<SVGSVGElement | null>; showOpen?: boolean }) {
  const [busy, setBusy] = React.useState(false);
  const url = typeof window === "undefined" ? "" : certificateUrl(window.location.origin, c);

  const png = async () => {
    if (!svg.current) return;
    setBusy(true);
    try {
      downloadBlob(await svgToPng(svg.current), certificateFileName(c.name));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "The image could not be made.");
    } finally {
      setBusy(false);
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copied", { description: "Anyone with it sees this certificate, and nothing else from your House." });
    } catch {
      toast.error("Copy was blocked", { description: url });
    }
  };
  const share = async () => {
    try {
      await navigator.share({ title: `Death certificate: ${c.name}`, text: `${c.name} is dead. ${c.saved} a year, back in my hands.`, url });
    } catch {
      // The person closed the share sheet.
    }
  };

  return (
    <div className="flex flex-wrap gap-2">
      <Button size="sm" disabled={busy} onClick={() => void png()} data-testid="certificate-download">
        <Download /> Download image
      </Button>
      <Button size="sm" variant="outline" onClick={() => void copy()} data-testid="certificate-copy">
        <Link2 /> Copy share link
      </Button>
      {typeof navigator !== "undefined" && "share" in navigator && (
        <Button size="sm" variant="outline" onClick={() => void share()}>
          <Share2 /> Share
        </Button>
      )}
      {showOpen && (
        <a href={url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 self-center text-sm text-muted-foreground underline-offset-4 hover:underline" data-testid="certificate-open">
          Open the public page <ExternalLink className="size-3" />
        </a>
      )}
    </div>
  );
}

export function CertificateHost() {
  const id = useUi((s) => s.certificateFor);
  const close = useUi((s) => s.closeCertificate);
  const { snapshot } = useHouse();
  const f = snapshot.possessions.find((p): p is Feeder => p.id === id && p.kind === "feeder");
  const c = f ? deathCertificate(f) : null;
  const svg = React.useRef<SVGSVGElement>(null);
  return (
    <Dialog open={!!c} onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-4xl" data-testid="certificate-dialog">
        {c && (
          <>
            <DialogHeader>
              <DialogTitle className="font-display tracking-wide">Death certificate: {c.name}</DialogTitle>
              <DialogDescription>
                Proof it is dead, to keep or to show. The link holds only what is printed here: no account, no other possessions, no confirmation numbers.
              </DialogDescription>
            </DialogHeader>
            <CertificateSvg ref={svg} c={c} className="h-auto w-full rounded-md shadow-2xl" />
            <CertificateActions c={c} svg={svg} />
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
