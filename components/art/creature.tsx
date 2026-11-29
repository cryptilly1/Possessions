import * as React from "react";
import type { Feeder } from "@/lib/domain/types";
import { cn } from "@/lib/utils";

/**
 * The bestiary. Each feeder is drawn as a creature from real ghost lore, chosen by what the
 * subscription is. The creature is information: its state shows in the eyes and the glow.
 *
 *   wraith       streaming   a hooded watcher that sits in your evenings
 *   vampire      software    drinks steadily, politely
 *   specter      cloud       formless, follows you across devices
 *   banshee      fitness     wails when ignored
 *   poltergeist  apps        small, restless, moves your things
 *   revenant     news        keeps coming back from the grave
 *   shade        other       a shadow with no story yet
 */
export type CreatureKind =
  | "wraith"
  | "vampire"
  | "specter"
  | "banshee"
  | "poltergeist"
  | "revenant"
  | "shade"
  | "sentinel"
  | "hex"
  | "seal"
  | "relic";

export type CreatureState = "feeding" | "dormant" | "grown" | "defeated" | "calm" | "weakening" | "cursed";

const EYE: Record<CreatureState, string> = {
  feeding: "var(--blood)",
  dormant: "var(--ember)",
  grown: "var(--spectre)",
  defeated: "var(--muted-foreground)",
  calm: "var(--ecto)",
  weakening: "var(--ember)",
  cursed: "var(--spectre)",
};

/** Closed eyes read as asleep. Dormant but alive. */
function Eyes({ cx, cy, gap, r = 2.1, state }: { cx: number; cy: number; gap: number; r?: number; state: CreatureState }) {
  const color = EYE[state];
  if (state === "dormant") {
    return (
      <g stroke={color} strokeWidth="1.6" strokeLinecap="round" fill="none">
        <path d={`M${cx - gap - r} ${cy} q${r} ${r} ${r * 2} 0`} />
        <path d={`M${cx + gap - r} ${cy} q${r} ${r} ${r * 2} 0`} />
      </g>
    );
  }
  if (state === "defeated") {
    const x = (px: number) => (
      <g key={px} stroke={color} strokeWidth="1.4" strokeLinecap="round">
        <path d={`M${px - r} ${cy - r} l${r * 2} ${r * 2} M${px + r} ${cy - r} l${-r * 2} ${r * 2}`} />
      </g>
    );
    return <>{x(cx - gap)}{x(cx + gap)}</>;
  }
  return (
    <g fill={color} style={{ filter: `drop-shadow(0 0 2.5px ${color})` }}>
      <ellipse cx={cx - gap} cy={cy} rx={r} ry={r * 1.15} />
      <ellipse cx={cx + gap} cy={cy} rx={r} ry={r * 1.15} />
    </g>
  );
}

type Draw = (state: CreatureState) => React.ReactNode;

const VOID = "var(--crypt)";

const DRAW: Record<CreatureKind, Draw> = {
  wraith: (s) => (
    <>
      <path d="M32 5C20 5 14 17 14 30c0 12-4 22-9 28 8-2 14 2 21 0 2 4 10 4 12 0 7 2 13-2 21 0-5-6-9-16-9-28C50 17 44 5 32 5Z" fill="currentColor" />
      <path d="M32 13c-7 0-11 8-11 16 0 8 5 13 11 13s11-5 11-13c0-8-4-16-11-16Z" fill={VOID} />
      <path d="M26 20c2-3 10-3 12 0" stroke="currentColor" strokeOpacity=".35" fill="none" strokeWidth="1" />
      <Eyes cx={32} cy={28} gap={5} state={s} />
      <path d="M12 44c6 4 10 4 14 2M52 44c-6 4-10 4-14 2" stroke={VOID} strokeOpacity=".5" fill="none" strokeWidth="1" />
    </>
  ),
  vampire: (s) => (
    <>
      <path d="M4 58c2-14 8-24 18-28l10 10 10-10c10 4 16 14 18 28Z" fill="currentColor" />
      <path d="M22 30l10 14 10-14" fill="none" stroke={VOID} strokeOpacity=".6" strokeWidth="1.2" />
      <path d="M32 6c-8 0-13 7-13 16 0 8 5 15 13 15s13-7 13-15c0-9-5-16-13-16Z" fill="color-mix(in oklch, currentColor 78%, white)" />
      <path d="M19 19c4-1 9-6 13-11 4 5 9 10 13 11-3-9-8-14-13-14s-10 5-13 14Z" fill={VOID} />
      <Eyes cx={32} cy={23} gap={5} r={1.8} state={s} />
      <path d="M27 31c3 2 7 2 10 0" stroke={VOID} strokeWidth="1.3" fill="none" strokeLinecap="round" />
      <path d="M28.5 31.5l1 4 1-3zM35.5 31.5l-1 4-1-3z" fill="white" />
    </>
  ),
  specter: (s) => (
    <>
      <path d="M32 6c-10 0-16 8-16 18 0 8 2 14 0 22-1 6-5 8-9 10 8 1 12-1 15-5 2 4 6 5 10 5s8-1 10-5c3 4 7 6 15 5-4-2-8-4-9-10-2-8 0-14 0-22 0-10-6-18-16-18Z" fill="currentColor" fillOpacity=".92" />
      <ellipse cx="32" cy="38" rx="3.2" ry="4.6" fill={VOID} />
      <Eyes cx={32} cy={24} gap={6} r={2.6} state={s} />
    </>
  ),
  banshee: (s) => (
    <>
      <path d="M32 6C20 6 15 16 15 28c0 10-4 20-10 30 7-4 11-6 14-12 2 6 8 10 13 10s11-4 13-10c3 6 7 8 14 12-6-10-10-20-10-30C49 16 44 6 32 6Z" fill="currentColor" />
      <path d="M32 11c-6 0-10 6-10 14 0 8 4 13 10 13s10-5 10-13c0-8-4-14-10-14Z" fill="color-mix(in oklch, currentColor 70%, white)" />
      <path d="M17 24c-2 12-4 22-10 32M47 24c2 12 4 22 10 32M21 26c-1 10-3 18-7 28M43 26c1 10 3 18 7 28" stroke={VOID} strokeOpacity=".5" fill="none" strokeWidth="1" />
      <Eyes cx={32} cy={23} gap={4.6} r={1.7} state={s} />
      <ellipse cx="32" cy="32" rx="3" ry="4.5" fill={VOID} />
    </>
  ),
  poltergeist: (s) => (
    <>
      <path d="M32 14c-8 0-13 6-13 14v14c0 4 3 6 5 4 2 3 5 3 8 0 3 3 6 3 8 0 2 2 5 0 5-4V28c0-8-5-14-13-14Z" fill="currentColor" />
      <path d="M19 30c-5-2-9-8-10-14M45 30c5-2 9-8 10-14" stroke="currentColor" strokeWidth="4" strokeLinecap="round" fill="none" />
      <Eyes cx={32} cy={27} gap={5} r={2} state={s} />
      <path d="M28 34c2 2 6 2 8 0" stroke={VOID} strokeWidth="1.4" fill="none" strokeLinecap="round" />
      <g fill="currentColor" fillOpacity=".6"><rect x="4" y="6" width="6" height="6" rx="1" transform="rotate(20 7 9)" /><circle cx="56" cy="8" r="3" /><rect x="50" y="48" width="5" height="5" rx="1" transform="rotate(-18 52 50)" /></g>
    </>
  ),
  revenant: (s) => (
    <>
      <path d="M32 4c-9 0-15 6-15 15 0 5 2 8 4 10v6l-7 6-8 14c6-3 10-3 14 0 4-3 9-3 14 0 5-3 10-3 14 0 4-3 8-3 14 0l-8-14-7-6v-6c2-2 4-5 4-10 0-9-6-15-15-15Z" fill="currentColor" />
      <path d="M32 9c-6 0-10 4-10 10 0 4 2 7 4 8v4h12v-4c2-1 4-4 4-8 0-6-4-10-10-10Z" fill="color-mix(in oklch, currentColor 60%, white)" />
      <Eyes cx={32} cy={19} gap={4} r={2.4} state={s} />
      <path d="M31 24l1 3 1-3z" fill={VOID} />
      <path d="M28 29v3M32 29v3M36 29v3" stroke={VOID} strokeWidth="1.2" />
      <path d="M24 42h16M26 47h12" stroke={VOID} strokeOpacity=".55" strokeWidth="1.2" strokeLinecap="round" />
    </>
  ),
  shade: (s) => (
    <>
      <path d="M32 8c-11 0-18 8-18 20 0 9 2 14 0 22l6-4 6 6 6-5 6 5 6-6 6 4c-2-8 0-13 0-22C50 16 43 8 32 8Z" fill="currentColor" fillOpacity=".88" />
      <Eyes cx={32} cy={28} gap={6} r={2.6} state={s} />
    </>
  ),
  sentinel: (s) => (
    <>
      <path d="M32 4 8 12v18c0 15 10 25 24 30 14-5 24-15 24-30V12Z" fill="currentColor" />
      <path d="M32 10 14 16v14c0 11 7 19 18 24 11-5 18-13 18-24V16Z" fill={VOID} />
      <path d="M16 32c6-9 12-12 16-12s10 3 16 12c-6 9-12 12-16 12s-10-3-16-12Z" fill="none" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="32" cy="32" r="5" fill={EYE[s]} style={{ filter: `drop-shadow(0 0 3px ${EYE[s]})` }} />
      <circle cx="32" cy="32" r="1.8" fill={VOID} />
    </>
  ),
  hex: (s) => (
    <>
      <path d="M32 5c-12 0-20 8-20 20 0 7 3 11 7 14v8h8v-4h10v4h8v-8c4-3 7-7 7-14C52 13 44 5 32 5Z" fill="currentColor" />
      <circle cx="24" cy="26" r="6" fill={VOID} />
      <circle cx="40" cy="26" r="6" fill={VOID} />
      <circle cx="24" cy="26" r="2.2" fill={EYE[s]} style={{ filter: `drop-shadow(0 0 3px ${EYE[s]})` }} />
      <circle cx="40" cy="26" r="2.2" fill={EYE[s]} style={{ filter: `drop-shadow(0 0 3px ${EYE[s]})` }} />
      <path d="M32 33l-3 6h6z" fill={VOID} />
      <path d="M26 45v5M32 45v5M38 45v5" stroke={VOID} strokeWidth="1.4" />
      <path d="M8 56l12-6M56 56 44 50" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </>
  ),
  seal: (s) => (
    <>
      <path d="M32 4l6 4 7-1 3 7 7 3-1 7 4 6-4 6 1 7-7 3-3 7-7-1-6 4-6-4-7 1-3-7-7-3 1-7-4-6 4-6-1-7 7-3 3-7 7 1z" fill="currentColor" />
      <circle cx="32" cy="32" r="14" fill="none" stroke={VOID} strokeWidth="1.6" />
      <path d="M32 21l3 8 8 .5-6 5.5 2 8-7-4.5-7 4.5 2-8-6-5.5 8-.5z" fill={EYE[s]} />
    </>
  ),
  relic: (s) => (
    <>
      <path d="M14 8h30a6 6 0 0 1 6 6v36a6 6 0 0 0 6 6H20a6 6 0 0 1-6-6z" fill="currentColor" />
      <path d="M14 8a6 6 0 0 0-6 6v4h6z" fill="currentColor" fillOpacity=".7" />
      <path d="M22 20h22M22 28h22M22 36h14" stroke={VOID} strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="42" cy="44" r="4" fill={EYE[s]} />
    </>
  ),
};

const TONE: Record<CreatureState, string> = {
  feeding: "text-foreground/85",
  dormant: "text-foreground/55",
  grown: "text-foreground/90",
  defeated: "text-muted-foreground/60",
  calm: "text-foreground/85",
  weakening: "text-foreground/80",
  cursed: "text-foreground/85",
};

export function Creature({
  kind,
  state = "feeding",
  className,
  title,
  animate = true,
}: {
  kind: CreatureKind;
  state?: CreatureState;
  className?: string;
  title?: string;
  animate?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 64 64"
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      className={cn(
        "size-12 shrink-0",
        TONE[state],
        animate && state !== "defeated" && state !== "dormant" && "animate-drift",
        state === "defeated" && "grayscale",
        className,
      )}
    >
      {DRAW[kind](state)}
    </svg>
  );
}


export const FEEDER_CREATURE: Record<Feeder["subtype"], CreatureKind> = {
  streaming: "wraith",
  software: "vampire",
  cloud: "specter",
  fitness: "banshee",
  apps: "poltergeist",
  news: "revenant",
  other: "shade",
};

export const CREATURE_LORE: Record<CreatureKind, { name: string; lore: string }> = {
  wraith: { name: "Wraith", lore: "A hooded watcher that sits in your evenings and never leaves." },
  vampire: { name: "Vampire", lore: "Drinks steadily and politely, month after month." },
  specter: { name: "Specter", lore: "Formless. Follows you across every device." },
  banshee: { name: "Banshee", lore: "Wails when ignored, and still takes payment." },
  poltergeist: { name: "Poltergeist", lore: "Small and restless. Moves your things and your money." },
  revenant: { name: "Revenant", lore: "Keeps coming back from the grave, renewal after renewal." },
  shade: { name: "Shade", lore: "A shadow with no story yet." },
  sentinel: { name: "Sentinel", lore: "A ward. It stands guard until its time runs out." },
  hex: { name: "Hexed Skull", lore: "A recalled object. The curse is real." },
  seal: { name: "Seal", lore: "A license or identity that must be renewed before it fades." },
  relic: { name: "Relic", lore: "A document that proves you were promised something." },
};
