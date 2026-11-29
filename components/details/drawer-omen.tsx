"use client";

import type { HouseSnapshot, Possession } from "@/lib/domain/types";
import { daysUntil, nextRenewal, RITUAL_SOON_DAYS } from "@/lib/engine";
import { creatureFor } from "@/lib/presentation";

/** How the lanterns at the foot of the drawer feel about this possession. */
export type Omen = "calm" | "uneasy" | "dire";

export function omenFor(p: Possession, now: Date, s: HouseSnapshot): Omen {
  const { state } = creatureFor(p, now, s);
  if (state === "cursed") return "dire";
  if (state === "defeated") return p.kind === "feeder" ? "calm" : "dire";
  if (state === "dormant") return "dire";
  if (state === "grown" || state === "weakening") return "uneasy";
  if (p.kind === "feeder" && p.status === "active") {
    const r = nextRenewal(p, now);
    if (r && daysUntil(r, now) <= RITUAL_SOON_DAYS) return "uneasy";
  }
  return "calm";
}

const CAPTION: Record<Omen, string> = {
  calm: "The lanterns burn steady.",
  uneasy: "The lanterns gutter. Something is coming due.",
  dire: "The lanterns scream.",
};

/**
 * The foot of the details drawer. The 3D jack-o'-lanterns render here; until their models load
 * (or when WebGL is unavailable) this is the candle-glow fallback, coloured by the omen.
 */
export function DrawerOmen({ omen, children }: { omen: Omen; children?: React.ReactNode }) {
  return (
    <footer className="drawer-omen relative h-36 shrink-0 overflow-hidden border-t border-border" data-omen={omen} data-testid="drawer-omen">
      <div aria-hidden className="drawer-omen-glow" />
      {children}
      <p className="absolute inset-x-0 bottom-2 text-center font-display text-[0.7rem] tracking-[0.2em] text-muted-foreground uppercase">
        {CAPTION[omen]}
      </p>
    </footer>
  );
}
