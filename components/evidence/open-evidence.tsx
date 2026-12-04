"use client";

import { Eye } from "lucide-react";
import * as React from "react";
import { buttonVariants } from "@/components/ui/button";
import type { Evidence } from "@/lib/domain/types";
import { cn } from "@/lib/utils";
import { EvidenceViewer } from "./evidence-viewer";

/**
 * Open the kept file inside the app. A button, not a new tab: the viewer is a modal, so nothing can be blocked as
 * a pop-up, and the file can be downloaded from there. With no file kept, it says so instead of offering a dead button.
 */
export function OpenEvidence({ evidence, variant = "link" }: { evidence: Evidence; variant?: "link" | "button" }) {
  const [open, setOpen] = React.useState(false);

  if (!evidence.url) {
    return (
      <span className="shrink-0 text-xs text-muted-foreground" title="No file is attached to this record. The upload did not complete, or the details were entered without a file. Add the receipt again to keep the file.">
        No file kept
      </span>
    );
  }
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Open ${evidence.fileName}`}
        className={cn(variant === "button" ? buttonVariants({ size: "sm", variant: "outline" }) : "shrink-0 text-xs text-blood underline-offset-4 hover:underline")}
      >
        {variant === "button" ? (
          <>
            Open file <Eye />
          </>
        ) : (
          "Open"
        )}
      </button>
      {open && <EvidenceViewer evidence={evidence} onClose={() => setOpen(false)} />}
    </>
  );
}
