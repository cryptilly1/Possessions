"use client";

import * as React from "react";
import { toast } from "sonner";
import { usePresences } from "@/components/haunt/presences";
import { captureRemoval } from "@/lib/domain/ops";
import type { Possession } from "@/lib/domain/types";
import { cue } from "@/lib/haunt/audio";
import { burnAway, dragUnder, motionAllowed } from "@/lib/haunt/effects";
import { useHouse } from "@/lib/repo/house-provider";
import { useUi } from "@/lib/ui-store";

/**
 * Remove a possession the haunted way, from anywhere: feeders are banished by the Exorcist and burn,
 * things you own are dragged under. For seven seconds, Undo brings it clawing back with everything it had.
 */
export function useBanish() {
  const { snapshot, apply } = useHouse();
  return React.useCallback(
    async (target: Possession) => {
      const removed = captureRemoval(snapshot, target.id);
      const row = document.querySelector<HTMLElement>(`[data-testid="possession-${target.id}"], [data-possession-card="${target.id}"]`);
      if (target.kind === "feeder") {
        if (motionAllowed()) {
          usePresences.getState().summon("exorcist", { side: "right" });
          await new Promise((r) => window.setTimeout(r, 650));
        }
        await burnAway(row);
      } else {
        await dragUnder(row);
      }
      const r = await apply({ type: "possession.delete", id: target.id });
      if (r.ok && removed) {
        toast(`${target.name} is gone.`, {
          description: "Changed your mind? It can still claw its way back.",
          duration: 7000,
          action: {
            label: "Undo",
            onClick: async () => {
              const back = await apply({ type: "possession.restore", removed });
              if (!back.ok) return;
              cue.claw();
              useUi.getState().setRisenId(target.id);
              window.setTimeout(() => useUi.getState().setRisenId(null), 1800);
            },
          },
        });
      }
      return r;
    },
    [snapshot, apply],
  );
}
