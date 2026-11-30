"use client";

import * as React from "react";
import { create } from "zustand";
import { cue } from "@/lib/haunt/audio";
import { hauntEnabled, useHaunt } from "@/lib/haunt/store";
import { handSvg } from "@/lib/haunt/hand";
import { Apparition } from "./apparition";

/** Something at the edge of the screen. Each one comes and goes on its own. */
export type PresenceKind = "eyes" | "hand" | "face" | "walker" | "exorcist";
interface Presence {
  id: number;
  kind: PresenceKind;
  side: "left" | "right" | "top" | "bottom";
  at: number; // 0..1 along that edge
}
interface PresenceState {
  current: Presence[];
  summon: (kind: PresenceKind, opts?: Partial<Omit<Presence, "id" | "kind">>) => void;
  dismiss: (id: number) => void;
}
export const usePresences = create<PresenceState>((set) => ({
  current: [],
  summon: (kind, opts) =>
    set((s) => ({
      current: [
        ...s.current.filter((p) => p.kind !== kind),
        {
          id: Date.now() + Math.random(),
          kind,
          side: opts?.side ?? (Math.random() < 0.5 ? "left" : "right"),
          at: opts?.at ?? 0.25 + Math.random() * 0.5,
        },
      ],
    })),
  dismiss: (id) => set((s) => ({ current: s.current.filter((p) => p.id !== id) })),
}));

/** Calls `onMove` with the pointer's distance and direction from an element, outside of render. */
function useWatch(ref: React.RefObject<HTMLElement | null>, onMove: (dx: number, dy: number, dist: number) => void) {
  const cb = React.useRef(onMove);
  React.useEffect(() => {
    cb.current = onMove;
  });
  React.useEffect(() => {
    const on = (e: PointerEvent) => {
      const r = ref.current?.getBoundingClientRect();
      if (!r) return;
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      cb.current(dx, dy, Math.hypot(dx, dy));
    };
    window.addEventListener("pointermove", on, { passive: true });
    return () => window.removeEventListener("pointermove", on);
  }, [ref]);
}

/**
 * Eyes in the dark at the edge of the screen. They follow the cursor and snap shut if it comes near.
 * Real eyes catch light as a small hot iris and a wet highlight; the rest is darkness.
 */
function Eyes({ p, done }: { p: Presence; done: () => void }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [shut, setShut] = React.useState(false);
  const [look, setLook] = React.useState({ x: 0, y: 0 });
  React.useEffect(() => {
    const t = window.setTimeout(done, 7500);
    return () => window.clearTimeout(t);
  }, [done]);
  useWatch(ref, (dx, dy, dist) => {
    if (shut) return;
    if (dist < 170) {
      setShut(true);
      window.setTimeout(done, 450);
      return;
    }
    setLook({ x: (dx / dist) * Math.min(4, dist / 60), y: (dy / dist) * Math.min(2.5, dist / 80) });
  });
  const style: React.CSSProperties =
    p.side === "left" ? { left: 18, top: `${p.at * 100}%` } : p.side === "right" ? { right: 18, top: `${p.at * 100}%` } : { left: `${p.at * 100}%`, bottom: 26 };
  return (
    <div ref={ref} className="presence-eyes" data-shut={shut} style={style} data-testid="presence-eyes">
      {[0, 1].map((i) => (
        <span key={i} className="presence-eye">
          <span className="presence-iris" style={{ transform: `translate(${look.x}px, ${look.y}px)` }}>
            <span className="presence-pupil" />
          </span>
        </span>
      ))}
    </div>
  );
}

/** A long, pale hand curls over the edge of the screen, taps once, and pulls back if you come close. */
function Hand({ p, done }: { p: Presence; done: () => void }) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [markup] = React.useState(handSvg);
  const [leaving, setLeaving] = React.useState(false);
  React.useEffect(() => {
    const t = window.setTimeout(() => setLeaving(true), 6500);
    return () => window.clearTimeout(t);
  }, []);
  React.useEffect(() => {
    if (!leaving) return;
    const t = window.setTimeout(done, 700);
    return () => window.clearTimeout(t);
  }, [leaving, done]);
  useWatch(ref, (_dx, _dy, dist) => {
    if (!leaving && dist < 160) setLeaving(true);
  });
  const side = p.side === "left" || p.side === "right" ? p.side : "right";
  return (
    <div ref={ref} className="presence-hand" data-side={side} data-leaving={leaving} style={{ top: `${p.at * 100}%` }} data-testid="presence-hand">
      <div className="h-full w-full" dangerouslySetInnerHTML={{ __html: markup }} />
    </div>
  );
}

/** For half a second, a face at the edge of the screen. Gone before you can look at it. */
function Face({ p, done }: { p: Presence; done: () => void }) {
  React.useEffect(() => {
    const t = window.setTimeout(done, 1600);
    return () => window.clearTimeout(t);
  }, [done]);
  const side = p.side === "left" || p.side === "right" ? p.side : "left";
  return (
    <div className="presence-face" data-side={side} style={{ top: `${Math.min(0.6, p.at) * 100}%` }} data-testid="presence-face">
      <Apparition width={200} height={240} className="h-full w-full" />
    </div>
  );
}

/** A tall figure walks across the bottom of the room, behind the cards. You hear it before you see it. */
function Walker({ p, done }: { p: Presence; done: () => void }) {
  const fromLeft = p.side !== "right";
  React.useEffect(() => {
    cue.footstepsPast();
    const t = window.setTimeout(done, 11_000);
    return () => window.clearTimeout(t);
  }, [done]);
  return (
    <div className="presence-walker" data-from={fromLeft ? "left" : "right"} data-testid="presence-walker">
      <svg viewBox="0 0 60 200" className="h-full w-full" aria-hidden>
        <defs>
          <radialGradient id="walker-fade" cx="0.5" cy="0.4" r="0.7">
            <stop offset="0" stopColor="#050307" stopOpacity="0.95" />
            <stop offset="1" stopColor="#050307" stopOpacity="0" />
          </radialGradient>
        </defs>
        <g className="presence-walker-body">
          <ellipse cx="30" cy="22" rx="9" ry="11" fill="#040205" />
          <path d="M14 40 C18 33 42 33 46 40 L52 110 C50 130 46 160 44 196 L36 196 L31 120 L28 120 L24 196 L16 196 C14 160 10 130 8 110 Z" fill="#040205" />
          <path d="M12 44 C6 70 4 96 6 118 L10 118 C12 96 14 72 18 50 Z" fill="#040205" />
          <path d="M48 44 C54 70 56 96 54 118 L50 118 C48 96 46 72 42 50 Z" fill="#040205" />
        </g>
        <rect width="60" height="200" fill="url(#walker-fade)" opacity="0.35" />
      </svg>
    </div>
  );
}

/**
 * When something is banished, the Exorcist rises at the edge of the screen: a hooded figure lit from
 * behind, who lifts one hand towards it. Seen only as a silhouette with a rim of light.
 */
export function Exorcist({ p, done }: { p: Presence; done: () => void }) {
  React.useEffect(() => {
    cue.banish();
    const t = window.setTimeout(done, 2600);
    return () => window.clearTimeout(t);
  }, [done]);
  return (
    <div className="presence-exorcist" data-side={p.side === "left" ? "left" : "right"} data-testid="presence-exorcist">
      <div className="presence-exorcist-glow" />
      <svg viewBox="0 0 220 400" className="presence-exorcist-figure" aria-hidden>
        <defs>
          <linearGradient id="exo-rim" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#ffd9a0" stopOpacity="0.9" />
            <stop offset="0.08" stopColor="#ffb060" stopOpacity="0.25" />
            <stop offset="0.2" stopColor="#000" stopOpacity="0" />
          </linearGradient>
        </defs>
        {/* Robe and hood. */}
        <path d="M110 30 C78 30 64 58 66 86 C52 98 44 130 40 170 C34 240 26 320 18 400 L202 400 C194 320 186 240 180 170 C176 130 168 98 154 86 C156 58 142 30 110 30 Z" fill="#050306" />
        <path d="M110 30 C78 30 64 58 66 86 C52 98 44 130 40 170 C34 240 26 320 18 400" fill="none" stroke="url(#exo-rim)" strokeWidth="5" />
        {/* The darkness inside the hood. */}
        <path d="M110 52 C92 52 84 70 86 90 C96 98 124 98 134 90 C136 70 128 52 110 52 Z" fill="#000" />
        {/* The raised arm: a sleeve and an open hand. */}
        <g className="presence-exorcist-arm" style={{ transformOrigin: "150px 128px" }}>
          <path d="M146 118 C168 112 188 98 198 74 L210 80 C204 108 182 130 156 140 Z" fill="#050306" />
          <path d="M198 72 C200 62 204 54 208 52 C210 58 208 64 209 66 C212 56 216 50 220 50 C220 58 216 66 216 70 C220 64 224 60 228 62 C224 70 220 76 218 82 L208 84 Z" fill="#2a2420" />
          <circle cx="212" cy="68" r="22" className="presence-exorcist-palm" />
        </g>
      </svg>
    </div>
  );
}

/** Mounts whatever is present, and on its own summons one now and then. */
export function Presences() {
  const current = usePresences((s) => s.current);
  const summon = usePresences((s) => s.summon);
  const dismiss = usePresences((s) => s.dismiss);
  const ready = useHaunt((s) => s.ready);
  const level = useHaunt((s) => s.level);
  const reduced = useHaunt((s) => s.reduced);
  const automated = useHaunt((s) => s.automated);
  const enabled = hauntEnabled({ ready, level, reduced, automated });

  React.useEffect(() => {
    if (!enabled) return;
    let t = 0;
    const next = () => {
      const [min, max] = level === "terrifying" ? [22_000, 45_000] : [40_000, 80_000];
      t = window.setTimeout(() => {
        const busy = document.querySelector('[role="dialog"], [role="alertdialog"], [data-testid="approach"], [data-testid="jumpscare"]');
        if (document.visibilityState === "visible" && !busy && !useHaunt.getState().scare) {
          const r = Math.random();
          summon(r < 0.34 ? "eyes" : r < 0.6 ? "hand" : r < 0.82 ? "face" : "walker");
        }
        next();
      }, min + Math.random() * (max - min));
    };
    // The first one comes sooner, so a short visit still meets something.
    t = window.setTimeout(() => {
      summon("eyes");
      next();
    }, 15_000 + Math.random() * 10_000);
    return () => window.clearTimeout(t);
  }, [enabled, level, summon]);

  // Development and test builds only: summon a presence from the console or a test, e.g. __haunt("hand").
  React.useEffect(() => {
    if (process.env.NODE_ENV === "production") return;
    (window as unknown as { __haunt?: (k: PresenceKind) => void }).__haunt = (k) => summon(k);
  }, [summon]);

  if (!enabled) return null;
  const walkers = current.filter((p) => p.kind === "walker");
  return (
    <>
    {/* Behind the page: the walker passes behind the cards, seen in the gaps. */}
    <div aria-hidden className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      {walkers.map((p) => (
        <Walker key={p.id} p={p} done={() => dismiss(p.id)} />
      ))}
    </div>
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[60] overflow-hidden">
      {current.filter((p) => p.kind !== "walker").map((p) => {
        const done = () => dismiss(p.id);
        switch (p.kind) {
          case "eyes":
            return <Eyes key={p.id} p={p} done={done} />;
          case "hand":
            return <Hand key={p.id} p={p} done={done} />;
          case "face":
            return <Face key={p.id} p={p} done={done} />;
          case "walker":
            return null;
          case "exorcist":
            return <Exorcist key={p.id} p={p} done={done} />;
        }
      })}
    </div>
    </>
  );
}
