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
    const t = window.setTimeout(done, 2800);
    return () => window.clearTimeout(t);
  }, [done]);
  // Sparks leave the wand tip in a fan towards the thing being banished (to the figure's right in the drawing).
  const sparks = React.useMemo(
    () =>
      Array.from({ length: 22 }, (_, i) => {
        const a = -2.4 + (i / 21) * 1.5 + ((i * 37) % 10) / 40;
        const d = 60 + ((i * 53) % 90);
        return { dx: Math.cos(a) * d, dy: Math.sin(a) * d, delay: 0.95 + ((i * 7) % 10) / 14, size: 1.4 + ((i * 11) % 5) / 2.5, hue: i % 3 };
      }),
    [],
  );
  return (
    <div className="presence-exorcist" data-side={p.side === "left" ? "left" : "right"} data-testid="presence-exorcist">
      <div className="presence-exorcist-glow" />
      <svg viewBox="0 0 280 440" className="presence-exorcist-figure" aria-hidden>
        <defs>
          <linearGradient id="ex-robe" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#1a1218" />
            <stop offset="0.25" stopColor="#0b080c" />
            <stop offset="0.7" stopColor="#060407" />
            <stop offset="1" stopColor="#120c10" />
          </linearGradient>
          <linearGradient id="ex-fold" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#000" stopOpacity="0" />
            <stop offset="0.5" stopColor="#000" stopOpacity="0.85" />
            <stop offset="1" stopColor="#000" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="ex-rim" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0" stopColor="#ffd9a0" stopOpacity="0.95" />
            <stop offset="0.1" stopColor="#ffa050" stopOpacity="0.3" />
            <stop offset="0.25" stopColor="#000" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="ex-stole" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#3a0a10" />
            <stop offset="1" stopColor="#1c0408" />
          </linearGradient>
          <radialGradient id="ex-hood" cx="0.5" cy="0.45" r="0.6">
            <stop offset="0" stopColor="#000" />
            <stop offset="0.75" stopColor="#030203" />
            <stop offset="1" stopColor="#120b0e" />
          </radialGradient>
          <radialGradient id="ex-book" cx="0.5" cy="0.5" r="0.6">
            <stop offset="0" stopColor="#ffcf7a" stopOpacity="0.9" />
            <stop offset="1" stopColor="#ff7a2a" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="ex-wand" x1="0" y1="1" x2="0" y2="0">
            <stop offset="0" stopColor="#1a0f08" />
            <stop offset="0.8" stopColor="#3d2614" />
            <stop offset="1" stopColor="#6a4422" />
          </linearGradient>
          <filter id="ex-soft"><feGaussianBlur stdDeviation="0.6" /></filter>
          <filter id="ex-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3" /></filter>
        </defs>

        <g filter="url(#ex-soft)">
          {/* Cloak behind, and the robe. */}
          <path d="M140 34 C100 34 82 66 84 98 C62 112 50 150 46 196 C40 268 32 352 20 440 L260 440 C248 352 240 268 234 196 C230 150 218 112 196 98 C198 66 180 34 140 34 Z" fill="url(#ex-robe)" />
          {/* Folds falling from the shoulders. */}
          {[
            "M98 150 C92 230 84 330 74 440 L92 440 C98 330 104 236 108 156 Z",
            "M132 170 C130 260 126 350 122 440 L138 440 C140 350 142 262 142 172 Z",
            "M176 160 C182 240 188 340 196 440 L212 440 C204 340 196 236 186 154 Z",
          ].map((d, i) => (
            <path key={i} d={d} fill="url(#ex-fold)" opacity="0.55" />
          ))}
          {/* Stole: a dark red sash with stitched sigils, hanging from the neck. */}
          <path d="M118 104 C116 180 112 300 108 420 L128 420 C130 300 134 182 136 108 Z" fill="url(#ex-stole)" />
          <path d="M162 104 C164 180 168 300 172 420 L152 420 C150 300 146 182 144 108 Z" fill="url(#ex-stole)" />
          {[190, 260, 330, 396].map((y) => (
            <g key={y} stroke="#9a7a3a" strokeWidth="1.2" fill="none" opacity="0.7">
              <circle cx={118} cy={y} r="5" />
              <path d={`M${113} ${y} h10 M${118} ${y - 5} v10`} opacity="0.6" />
              <circle cx={162} cy={y} r="5" />
              <path d={`M${157} ${y} l10 -4 M${157} ${y} l10 4`} opacity="0.6" />
            </g>
          ))}
          {/* Rope belt with a knot and a tassel. */}
          <path d="M70 232 C110 246 170 246 210 232" stroke="#4a3a26" strokeWidth="5" fill="none" />
          <path d="M150 244 C152 270 148 300 152 318" stroke="#4a3a26" strokeWidth="3.5" fill="none" />
          <path d="M146 318 l12 0 l-2 22 l-8 0 z" fill="#4a3a26" />
          {/* Hood and the dark inside it, with two faint embers for eyes. */}
          <path d="M140 34 C100 34 82 66 84 98 C96 112 112 118 140 118 C168 118 184 112 196 98 C198 66 180 34 140 34 Z" fill="url(#ex-robe)" />
          <path d="M140 54 C114 54 104 74 106 100 C118 108 162 108 174 100 C176 74 166 54 140 54 Z" fill="url(#ex-hood)" />
          <g className="presence-exorcist-eyes">
            <circle cx="128" cy="86" r="2.2" fill="#ff5a1e" />
            <circle cx="152" cy="86" r="2.2" fill="#ff5a1e" />
          </g>
          {/* Rim light: the fire is behind him. */}
          <path d="M140 34 C100 34 82 66 84 98 C62 112 50 150 46 196 C40 268 32 352 20 440" fill="none" stroke="url(#ex-rim)" strokeWidth="6" />
          {/* The grimoire, held to the chest, its page glowing. */}
          <g transform="translate(60 168) rotate(-12)">
            <rect x="0" y="0" width="52" height="40" rx="3" fill="#2a1a10" stroke="#5a3e22" strokeWidth="1.5" />
            <rect x="4" y="4" width="44" height="32" rx="2" fill="url(#ex-book)" className="presence-exorcist-page" />
            <path d="M26 4 v32" stroke="#5a3e22" strokeWidth="1.2" />
          </g>
          <path d="M60 196 C64 186 78 182 90 186 L96 204 C84 206 70 206 60 196 Z" fill="#2e2620" />
        </g>

        {/* The raised arm, the wand, and what pours out of it. */}
        <g className="presence-exorcist-arm" style={{ transformOrigin: "196px 136px" }}>
          <path d="M188 120 C214 112 234 94 244 66 L262 74 C254 108 230 134 204 148 Z" fill="url(#ex-robe)" />
          <path d="M244 66 C248 58 256 54 262 56 C266 62 264 70 262 74 Z" fill="#2e2620" />
          <path d="M250 70 L270 4" stroke="url(#ex-wand)" strokeWidth="5" strokeLinecap="round" />
          <path d="M268 10 l-4 -6 l6 -4 l4 6 z" fill="#c8a060" opacity="0.9" />
          {/* Fire at the tip. */}
          <g className="presence-exorcist-fire" style={{ transformOrigin: "271px 2px" }}>
            <ellipse cx="271" cy="-4" rx="12" ry="18" fill="#ff6a1a" filter="url(#ex-glow)" opacity="0.9" />
            <path d="M271 -24 C264 -12 262 -4 266 4 C268 0 270 -2 271 2 C273 -2 275 0 277 4 C281 -4 278 -12 271 -24 Z" fill="#ffd27a" />
            <path d="M271 -14 C268 -8 268 -2 270 2 C272 -1 274 -6 271 -14 Z" fill="#fff6d6" />
          </g>
          <g className="presence-exorcist-sparks">
            {sparks.map((sp, i) => (
              <circle
                key={i}
                cx="271"
                cy="-4"
                r={sp.size}
                fill={sp.hue === 0 ? "#fff1b8" : sp.hue === 1 ? "#ffb347" : "#ff6a1e"}
                style={{ "--dx": `${sp.dx}px`, "--dy": `${sp.dy}px`, animationDelay: `${sp.delay}s` } as React.CSSProperties}
              />
            ))}
          </g>
        </g>
      </svg>
      <div className="presence-exorcist-smoke" />
    </div>
  );
}

/** Mounts whatever is present, and on its own summons one now and then. */
export function Presences({ layer }: { layer: "behind" | "front" }) {
  const current = usePresences((s) => s.current);
  const summon = usePresences((s) => s.summon);
  const dismiss = usePresences((s) => s.dismiss);
  const ready = useHaunt((s) => s.ready);
  const level = useHaunt((s) => s.level);
  const reduced = useHaunt((s) => s.reduced);
  const automated = useHaunt((s) => s.automated);
  const enabled = hauntEnabled({ ready, level, reduced, automated });

  React.useEffect(() => {
    // One scheduler for both layers: the front layer runs it.
    if (!enabled || layer !== "front") return;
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
  }, [enabled, level, summon, layer]);

  // Development and test builds only: summon a presence from the console or a test, e.g. __haunt("hand").
  React.useEffect(() => {
    if (process.env.NODE_ENV === "production" || layer !== "front") return;
    (window as unknown as { __haunt?: (k: PresenceKind) => void }).__haunt = (k) => summon(k);
  }, [summon, layer]);

  if (!enabled) return null;
  // Behind the page: the walker passes behind the cards, seen in the gaps.
  if (layer === "behind") {
    return (
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        {current
          .filter((p) => p.kind === "walker")
          .map((p) => (
            <Walker key={p.id} p={p} done={() => dismiss(p.id)} />
          ))}
      </div>
    );
  }
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[60] overflow-hidden">
      {current
        .filter((p) => p.kind !== "walker")
        .map((p) => {
          const done = () => dismiss(p.id);
          switch (p.kind) {
            case "eyes":
              return <Eyes key={p.id} p={p} done={done} />;
            case "hand":
              return <Hand key={p.id} p={p} done={done} />;
            case "face":
              return <Face key={p.id} p={p} done={done} />;
            case "exorcist":
              return <Exorcist key={p.id} p={p} done={done} />;
            default:
              return null;
          }
        })}
    </div>
  );
}
