"use client";

import { ScanSearch } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { useHaunt } from "@/lib/haunt/store";
import { Button } from "@/components/ui/button";
import type { Curse } from "@/lib/domain/types";
import { ownedObjects } from "@/lib/curses/cpsc";
import { useHouse } from "@/lib/repo/house-provider";

/** Asks the server to match owned objects against official CPSC recalls, then records new curses. */
export function useCurseScan() {
  const { snapshot, apply } = useHouse();
  const [busy, setBusy] = React.useState(false);

  const scan = React.useCallback(
    async (opts?: { quiet?: boolean }) => {
      const items = ownedObjects(snapshot.possessions).filter((o) => o.brand && o.model);
      if (items.length === 0) {
        if (!opts?.quiet) toast("Nothing to check yet.", { description: "Add a brand and model to a ward so recalls can be matched." });
        return;
      }
      setBusy(true);
      try {
        const res = await fetch("/api/curses", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ items }),
        });
        if (!res.ok) {
          const body = (await res.json().catch(() => ({}))) as { error?: string };
          if (!opts?.quiet) toast.error(body.error ?? "The recall scan failed.");
          return;
        }
        const data = (await res.json()) as { curses: Omit<Curse, "houseId">[]; checked: number; live: boolean };
        const known = new Set(snapshot.curses.map((c) => c.id));
        const fresh = data.curses.filter((c) => !known.has(c.id));
        if (fresh.length) {
          const r = await apply({ type: "curse.upsert", curses: fresh });
          // A recall on something you own is the one thing worth a real fright. Then the way out, at once.
          const first = fresh[0];
          const owner = snapshot.possessions.find((p) => p.id === first.possessionId);
          if (r.ok && owner) {
            useHaunt.getState().jumpscare({
              reason: "curse",
              title: fresh.length === 1 ? `Your ${owner.name} is hexed.` : `${fresh.length} of your things are hexed.`,
              body: `${first.title}. ${first.remedy ?? first.hazard}`,
              action: { label: "See what to do", href: `/hexes#${fresh[0].id}` },
            });
          }
        }
        if (!opts?.quiet) {
          toast(fresh.length ? `${fresh.length} new hex${fresh.length === 1 ? "" : "es"} detected` : "No new hexes", {
            description: `Checked ${data.checked} object${data.checked === 1 ? "" : "s"} against CPSC recalls${data.live ? "" : " (offline copy)"}.`,
          });
        }
      } catch {
        if (!opts?.quiet) toast.error("Could not reach the recall service.");
      } finally {
        setBusy(false);
      }
    },
    [snapshot.possessions, snapshot.curses, apply],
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
