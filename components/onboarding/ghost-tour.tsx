"use client";

import * as React from "react";
import { Creature } from "@/components/art/creature";
import { Button } from "@/components/ui/button";
import { useHouse } from "@/lib/repo/house-provider";
import { useUi } from "@/lib/ui-store";

const STEPS = [
  { target: "summon", title: "Summon", body: "This is how things enter the House. Add a subscription, a warranty, a passport, or drop a receipt and let the cauldron read it." },
  { target: "dungeon", title: "The Dungeon", body: "Where the House is investigated. It shows what is draining you and what is about to expire, and ends in a clear verdict." },
  { target: "confess", title: "The Confessor", body: "Say what you bought, or ask what the House knows. It answers from your data and never saves anything without your say." },
] as const;

interface Box {
  top: number;
  left: number;
  width: number;
  height: number;
}

/**
 * A short, non-blocking tour: a ghost points at three buttons. Nothing is dimmed or locked, so it can never
 * trap a user, and it can always be skipped.
 */
export function GhostTour() {
  const { snapshot, apply } = useHouse();
  const { tourOpen, endTour } = useUi();
  const [step, setStep] = React.useState(0);
  const [box, setBox] = React.useState<Box | null>(null);
  const current = STEPS[step];

  React.useEffect(() => {
    if (!tourOpen) return;
    const measure = () => {
      const el = document.querySelector<HTMLElement>(`[data-tour="${current.target}"]`);
      const r = el?.getBoundingClientRect();
      setBox(r && r.width > 0 ? { top: r.top - 6, left: r.left - 6, width: r.width + 12, height: r.height + 12 } : null);
    };
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [tourOpen, current.target]);

  if (!tourOpen) return null;

  const finish = async () => {
    endTour();
    setStep(0);
    if (!snapshot.house.crossing.ghostTourSeen) {
      await apply({ type: "house.update", patch: { crossing: { ...snapshot.house.crossing, ghostTourSeen: true } } });
    }
  };

  return (
    <>
      {box && <div aria-hidden className="pointer-events-none fixed z-[60] rounded-lg ring-2 ring-ecto shadow-[0_0_24px_4px_rgba(109,255,90,.45)] transition-all" style={box} />}
      <aside role="dialog" aria-label="Ghost tour" aria-live="polite" data-testid="ghost-tour" className="fixed right-4 top-[4.75rem] z-[61] w-[min(22rem,calc(100vw-2rem))] rounded-xl border border-ecto/40 bg-card p-4 shadow-2xl">
        <div className="flex gap-3">
          <Creature kind="specter" state="calm" className="size-14" />
          <div className="min-w-0 flex-1">
            <p className="text-[0.65rem] font-semibold uppercase tracking-[0.22em] text-ecto">
              Your guide · {step + 1} of {STEPS.length}
            </p>
            <h2 className="font-display text-base tracking-wide">{current.title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{current.body}</p>
          </div>
        </div>
        <div className="mt-3 flex justify-between">
          <Button variant="ghost" size="sm" onClick={() => void finish()}>
            Skip tour
          </Button>
          {step < STEPS.length - 1 ? (
            <Button size="sm" onClick={() => setStep(step + 1)}>
              Next
            </Button>
          ) : (
            <Button size="sm" onClick={() => void finish()}>
              Done
            </Button>
          )}
        </div>
      </aside>
    </>
  );
}
