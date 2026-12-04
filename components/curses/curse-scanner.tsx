"use client";

import { ScanSearch } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { useHaunt } from "@/lib/haunt/store";
import { Button } from "@/components/ui/button";
import type { Curse, Possession } from "@/lib/domain/types";
import { ownedObjects } from "@/lib/curses/cpsc";
import { useHouse } from "@/lib/repo/house-provider";

/** The scan in progress, if any. Scans run one after another, never side by side. */
let queue: Promise<void> = Promise.resolve();

type Apply = ReturnType<typeof useHouse>["apply"];

interface ScanInput {
  items: ReturnType<typeof ownedObjects>;
  possessions: Possession[];
  known: Set<string>;
  apply: Apply;
  quiet?: boolean;
}

async function scanNow({ items, possessions, known, apply, quiet }: ScanInput): Promise<void> {
  if (items.length === 0) {
    if (!quiet) toast("Nothing to check yet.", { description: "Add a brand and model to a ward so recalls can be matched." });
    return;
  }
  try {
    const res = await fetch("/api/curses", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ items }),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!quiet) toast.error(body.error ?? "The recall scan failed.");
      return;
    }
    const data = (await res.json()) as { curses: Omit<Curse, "houseId">[]; checked: number; live: boolean };
    let fresh = data.curses.filter((c) => !known.has(c.id));
    if (data.curses.length) {
      // Sent even when nothing is new: the House merges any duplicate notices it already holds.
      const r = await apply({ type: "curse.upsert", curses: fresh });
      if (r.ok) {
        // Only what the House kept is new. A recall that is the same notice as a hex it holds is not another hex.
        const held = new Set(r.snapshot.curses.map((c) => c.id));
        held.forEach((id) => known.add(id));
        fresh = fresh.filter((c) => held.has(c.id));
      } else fresh = [];
      // A recall on something you own is the one thing worth a real fright. Then the way out, at once.
      const first = fresh[0];
      const owner = first && possessions.find((p) => p.id === first.possessionId);
      if (first && owner) {
        useHaunt.getState().jumpscare({
          reason: "curse",
          title: fresh.length === 1 ? `Your ${owner.name} is hexed.` : `${fresh.length} of your things are hexed.`,
          body: `${first.title}. ${first.remedy ?? first.hazard}`,
          action: { label: "See what to do", href: `/hexes#${first.id}` },
        });
      }
    }
    if (!quiet) {
      toast(fresh.length ? `${fresh.length} new hex${fresh.length === 1 ? "" : "es"} detected` : "No new hexes", {
        description: `Checked ${data.checked} object${data.checked === 1 ? "" : "s"} against CPSC recalls${data.live ? "" : " (offline copy)"}.`,
      });
    }
  } catch {
    if (!quiet) toast.error("Could not reach the recall service.");
  }
}

/** Asks the server to match owned objects against official CPSC recalls, then records new curses. */
export function useCurseScan() {
  const { snapshot, apply } = useHouse();
  const [busy, setBusy] = React.useState(false);
  // Curses the House holds. A scan waits on the network, so it compares with this when it finishes, not when it began.
  const known = React.useRef(new Set<string>());
  React.useEffect(() => {
    // Mirror the House (in place, so a scan already holding the set sees it), so a reset hex can be found again.
    known.current.clear();
    snapshot.curses.forEach((c) => known.current.add(c.id));
  });

  const scan = React.useCallback(
    (opts?: { quiet?: boolean }): Promise<void> => {
      const input: ScanInput = {
        items: ownedObjects(snapshot.possessions).filter((o) => o.brand && o.model),
        possessions: snapshot.possessions,
        known: known.current,
        apply,
        quiet: opts?.quiet,
      };
      setBusy(true);
      // Queued behind any scan already running. Two at once each saw the hex as new and announced it twice.
      const next = queue.then(() => scanNow(input));
      queue = next;
      return next.finally(() => {
        if (queue === next) setBusy(false);
      });
    },
    [snapshot.possessions, apply],
  );

  return { scan, busy };
}

export function CurseScanner() {
  const { scan, busy } = useCurseScan();
  return (
    <Button variant="outline" onClick={() => void scan()} disabled={busy}>
      <ScanSearch /> {busy ? "Scanning…" : "Scan for recalls"}
    </Button>
  );
}
