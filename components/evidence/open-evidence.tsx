"use client";

import { ExternalLink } from "lucide-react";
import * as React from "react";
import { buttonVariants } from "@/components/ui/button";
import type { Evidence } from "@/lib/domain/types";
import { evidenceUrl } from "@/lib/evidence/storage";
import { cn } from "@/lib/utils";

/** A ready link, null when the file cannot be reached, undefined while it is still being prepared. */
export type EvidenceLink = string | null | undefined;

/**
 * Links for a list of evidence, prepared as soon as the list appears. Stored files need a short-lived signed link, and
 * a link that is already there is a plain anchor: nothing is opened from a script, so a pop-up blocker cannot stop it.
 */
export function useEvidenceLinks(evidence: Evidence[]): Record<string, EvidenceLink> {
  const [links, setLinks] = React.useState<Record<string, EvidenceLink>>({});
  const signature = evidence.map((e) => `${e.id}:${e.url ?? ""}`).join("|");

  React.useEffect(() => {
    let cancelled = false;
    const withFiles = evidence.filter((e) => e.url);
    void Promise.all(withFiles.map(async (e) => [e.id, (await evidenceUrl(e.url)) ?? null] as const)).then((entries) => {
      if (!cancelled) setLinks(Object.fromEntries(entries));
    });
    return () => {
      cancelled = true;
    };
    // `signature` stands for the list: it changes exactly when an id or a file changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  return links;
}

/** Open the original file, or say plainly why it cannot be opened. */
export function OpenEvidence({ evidence, link, variant = "link" }: { evidence: Evidence; link: EvidenceLink; variant?: "link" | "button" }) {
  if (!evidence.url) {
    return (
      <span className="shrink-0 text-xs text-muted-foreground" title="No file is attached to this record. The upload did not complete, or the details were entered without a file. Add the receipt again to keep the file.">
        No file kept
      </span>
    );
  }
  if (link === undefined) return <span className="shrink-0 text-xs text-muted-foreground">Preparing…</span>;
  if (link === null) {
    return (
      <span className="shrink-0 text-xs text-ember" title="The file is on record but could not be reached. In the demo, files only last for this browser session.">
        File unavailable
      </span>
    );
  }
  return (
    <a
      href={link}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Open ${evidence.fileName}`}
      className={cn(variant === "button" ? buttonVariants({ size: "sm", variant: "outline" }) : "shrink-0 text-xs text-blood underline-offset-4 hover:underline")}
    >
      {variant === "button" ? (
        <>
          Open file <ExternalLink />
        </>
      ) : (
        "Open"
      )}
    </a>
  );
}
