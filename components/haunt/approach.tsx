"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { Volume2, VolumeX } from "lucide-react";
import { EntranceBackdrop } from "@/components/entrance/entrance-backdrop";
import { audioReady, play, preload, unlock } from "@/lib/haunt/audio";
import { useHaunt } from "@/lib/haunt/store";

/** Stars at fixed positions so server and client agree. */
const STARS = Array.from({ length: 70 }, (_, i) => ({
  x: (i * 241) % 1600,
  y: (i * 97) % 430,
  r: 0.6 + ((i * 7) % 5) * 0.28,
  d: (i % 9) * 0.4,
}));

/** A bare tree as one path: a trunk with forking branches. */
function tree(x: number, y: number, h: number, lean: number): string {
  const parts: string[] = [];
  const branch = (bx: number, by: number, len: number, ang: number, depth: number) => {
    const ex = bx + Math.sin(ang) * len;
    const ey = by - Math.cos(ang) * len;
    parts.push(`M${bx.toFixed(1)} ${by.toFixed(1)} L${ex.toFixed(1)} ${ey.toFixed(1)}`);
    if (depth === 0) return;
    branch(ex, ey, len * 0.7, ang - 0.55, depth - 1);
    branch(ex, ey, len * 0.66, ang + 0.5, depth - 1);
    if (depth > 2) branch(ex, ey, len * 0.5, ang + 0.05, depth - 1);
  };
  branch(x, y, h * 0.34, lean, 5);
  return parts.join(" ");
}

const FENCE = Array.from({ length: 34 }, (_, i) => 120 + i * 40).filter((x) => x < 700 || x > 900);

/** The moonlit House on its hill. Shared by the approach and the login page. */
export function NightScene() {
  return (
    <svg viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" className="h-full w-full" aria-hidden focusable="false">
      <defs>
        <linearGradient id="ap-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#030208" />
          <stop offset="0.55" stopColor="#140b26" />
          <stop offset="1" stopColor="#3a1630" />
        </linearGradient>
        <radialGradient id="ap-moon-glow">
          <stop offset="0" stopColor="#efe9d2" stopOpacity="0.55" />
          <stop offset="1" stopColor="#efe9d2" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="ap-window">
          <stop offset="0" stopColor="#ffd37a" />
          <stop offset="1" stopColor="#e07a1f" />
        </radialGradient>
        <radialGradient id="ap-door">
          <stop offset="0" stopColor="#fff1b8" />
          <stop offset="1" stopColor="#d9641a" />
        </radialGradient>
        <linearGradient id="ap-path" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2a2236" />
          <stop offset="1" stopColor="#0a0812" />
        </linearGradient>
        <filter id="ap-blur" x="-20%" y="-50%" width="140%" height="200%">
          <feGaussianBlur stdDeviation="22" />
        </filter>
      </defs>

      <rect width="1600" height="900" fill="url(#ap-sky)" />
      {STARS.map((s, i) => (
        <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#f4efe0" className="ap-star" style={{ animationDelay: `${s.d}s` }} />
      ))}

      <circle cx="1230" cy="190" r="260" fill="url(#ap-moon-glow)" />
      <circle cx="1230" cy="190" r="74" fill="#ece6cf" />
      <circle cx="1208" cy="172" r="12" fill="#cfc8ad" opacity="0.7" />
      <circle cx="1252" cy="212" r="9" fill="#cfc8ad" opacity="0.7" />
      <circle cx="1240" cy="160" r="6" fill="#cfc8ad" opacity="0.6" />

      <g className="ap-cloud">
        <ellipse cx="1120" cy="205" rx="260" ry="26" fill="#0c0818" opacity="0.85" />
        <ellipse cx="1330" cy="170" rx="190" ry="20" fill="#0c0818" opacity="0.8" />
      </g>

      <path d="M0 640 C220 560 420 600 620 590 C860 575 1000 540 1240 580 C1420 605 1520 590 1600 570 L1600 900 L0 900 Z" fill="#0b0814" />

      {/* The House */}
      <g fill="#07050d" stroke="#2c2244" strokeWidth="2">
        <rect x="650" y="430" width="300" height="280" />
        <polygon points="620,432 800,296 980,432" />
        <rect x="575" y="340" width="96" height="372" />
        <polygon points="565,342 623,222 681,342" />
        <rect x="890" y="352" width="34" height="90" />
        <rect x="1000" y="470" width="14" height="240" />
        <polygon points="660,432 760,364 760,432" opacity="0" />
      </g>
      <g className="ap-windows">
        <rect x="690" y="500" width="62" height="86" rx="4" fill="url(#ap-window)" className="ap-flicker" />
        <rect x="850" y="500" width="62" height="86" rx="4" fill="url(#ap-window)" className="ap-flicker-b" />
        <circle cx="800" cy="372" r="22" fill="url(#ap-window)" className="ap-flicker-b" />
        <rect x="607" y="400" width="32" height="54" rx="3" fill="url(#ap-window)" className="ap-flicker" />
        <g stroke="#07050d" strokeWidth="4">
          <path d="M721 500 V586 M690 543 H752" />
          <path d="M881 500 V586 M850 543 H912" />
        </g>
      </g>
      {/* A figure in the attic window, only visible for a moment */}
      <g className="ap-figure" fill="#07050d">
        <circle cx="800" cy="368" r="6" />
        <rect x="796" y="372" width="8" height="14" />
      </g>

      <path d="M770 710 V630 A30 30 0 0 1 830 630 V710 Z" fill="url(#ap-door)" className="ap-door" />
      <rect x="745" y="710" width="110" height="10" fill="#120e1c" />
      <rect x="730" y="720" width="140" height="10" fill="#17122a" />

      {/* Path to the door */}
      <polygon points="722,730 878,730 1260,900 340,900" fill="url(#ap-path)" />

      {/* Iron fence with the gate left open */}
      <g stroke="#03020a" strokeWidth="5">
        <path d="M80 742 H700 M900 742 H1520" />
        {FENCE.map((x) => (
          <path key={x} d={`M${x} 700 V770 M${x - 7} 706 L${x} 690 L${x + 7} 706`} fill="none" />
        ))}
        <path d="M700 700 V772 M900 700 V772" strokeWidth="9" />
      </g>

      {/* Dead trees */}
      <g stroke="#03020a" strokeWidth="7" strokeLinecap="round" fill="none">
        <path d={tree(250, 770, 470, 0.12)} />
        <path d={tree(1390, 780, 420, -0.1)} />
      </g>
      <g stroke="#03020a" strokeWidth="5" strokeLinecap="round" fill="none" opacity="0.8">
        <path d={tree(40, 790, 330, 0.05)} />
        <path d={tree(1560, 790, 300, -0.06)} />
      </g>

      {/* Ground fog */}
      <g filter="url(#ap-blur)" fill="#8d86a8" className="ap-fog-a" opacity="0.4">
        <ellipse cx="300" cy="800" rx="360" ry="46" />
        <ellipse cx="1150" cy="830" rx="420" ry="52" />
      </g>
      <g filter="url(#ap-blur)" fill="#a39cbd" className="ap-fog-b" opacity="0.32">
        <ellipse cx="760" cy="760" rx="300" ry="38" />
        <ellipse cx="1450" cy="780" rx="300" ry="40" />
      </g>
    </svg>
  );
}

/**
 * The approach: the first time this browser opens the app, it starts on a moonlit walk up to the House.
 * Sanctum can replay it.
 * Click, any key or Skip jumps straight in. Reduced motion and Calm skip it (see the store).
 */
export function Approach() {
  const phase = useHaunt((s) => s.approach);
  const leave = useHaunt((s) => s.leaveApproach);
  const finish = useHaunt((s) => s.finishApproach);
  const enter = useHaunt((s) => s.enterHouse);
  const arriveOutside = useHaunt((s) => s.arriveOutside);
  const router = useRouter();
  const enterRef = React.useRef<HTMLButtonElement>(null);
  // Came out from inside the House (Step outside), rather than arriving for the first time.
  const [cameOut, setCameOut] = React.useState(false);
  if (phase === "returning" && !cameOut) setCameOut(true);
  if ((phase === "done" || phase === "idle") && cameOut) setCameOut(false);

  // Backing out: any key or click skips to the gate.
  React.useEffect(() => {
    if (phase !== "returning") return;
    preload(["door", "footsteps"]);
    const onKey = () => arriveOutside();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, arriveOutside]);

  // The gate: a still night until the visitor chooses to walk in. Their click is what lets the House speak.
  React.useEffect(() => {
    if (phase !== "gate") return;
    enterRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") leave(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [phase, leave]);

  const reduced = useHaunt((s) => s.reduced);
  const [painted, setPainted] = React.useState(false);

  // Any key during the walk skips it. The 3D scene owns timing and sound; the painted fallback plays its own.
  React.useEffect(() => {
    if (phase !== "walking") return;
    preload(["bats", "wings", "door", "thunder", "footsteps"]);
    const onKey = () => leave(true);
    window.addEventListener("keydown", onKey);
    let steps: { stop: (f?: number) => void } | null = null;
    let t = 0;
    if (painted) {
      steps = play("footsteps", { volume: 0.75, duration: 4.8 });
      play("thunder", { volume: 0.85, at: 1.95, reverb: 0.3 });
      play("door", { volume: 0.8, at: 3.7, reverb: 0.5 });
      t = window.setTimeout(() => leave(false), 4600);
    }
    return () => {
      steps?.stop(0.3);
      window.clearTimeout(t);
      window.removeEventListener("keydown", onKey);
    };
  }, [phase, leave, painted]);

  React.useEffect(() => {
    if (phase !== "leaving") return;
    const t = window.setTimeout(finish, 1300);
    return () => window.clearTimeout(t);
  }, [phase, finish]);

  if (phase === "idle" || phase === "done") return null;
  const gate = phase === "gate";
  const returning = phase === "returning";

  return (
    <div
      className="approach-root fixed inset-0 z-[80] overflow-hidden bg-[#030208]"
      data-testid="approach"
      data-phase={phase}
      role="dialog"
      aria-label="Approaching the House"
      onClick={() => (returning ? arriveOutside() : !gate && leave(true))}
    >
      <div className={phase === "leaving" ? "approach-fade h-full w-full" : "h-full w-full"}>
        <EntranceBackdrop
          stage={gate ? "gate" : returning ? "returning" : phase === "walking" ? "walking" : "inside"}
          reducedMotion={reduced}
          onArrive={() => leave(false)}
          onBack={arriveOutside}
          fallback={<PaintedApproach gate={gate || returning} onShown={() => setPainted(true)} />}
        />
        <div className={(returning ? "opacity-0 " : "") + "pointer-events-none absolute inset-x-0 top-[14%] flex flex-col items-center gap-3 text-center transition-opacity duration-700"}>
          <p className={(gate ? "approach-title-still" : "approach-title") + " font-display text-3xl tracking-[0.5em] text-[#ece6cf] md:text-5xl"}>POSSESSIONS</p>
          <p className={(gate ? "approach-sub-still" : "approach-sub") + " font-display text-sm tracking-[0.3em] text-[#c9bfa3]/80 md:text-base"}>
            Someone left the door open…
          </p>
        </div>
        <div className="approach-vignette" />
      </div>
      {gate && (
        <div className="absolute inset-x-0 bottom-[5%] flex flex-col items-center gap-3">
          <button
            ref={enterRef}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              enter();
            }}
            className="approach-enter font-display rounded-sm border border-[#e8862a]/60 bg-black/50 px-7 py-3 text-sm tracking-[0.35em] text-[#ece6cf] uppercase hover:bg-[#e8862a]/15 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#e8862a]"
          >
            Enter, if you dare
          </button>
          <p className="text-[0.7rem] tracking-[0.2em] text-white/50 uppercase">Best with sound on</p>
          <p className="mt-2 max-w-md px-6 text-center text-xs leading-relaxed text-white/60" data-testid="gate-extension-note">
            Before you go in: the Exorcist travels in a browser extension.{" "}
            <button
              type="button"
              className="underline decoration-[#e8862a]/60 underline-offset-4 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8862a]"
              onClick={(e) => {
                e.stopPropagation();
                leave(true);
                router.push("/extension");
              }}
            >
              Install it
            </button>
            , or in the demo try the Northwind card at the sample checkout.
          </p>
        </div>
      )}
      {(gate || returning) && <GateSoundSign />}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          leave(true);
        }}
        className="absolute right-4 top-4 rounded-md border border-white/20 bg-black/40 px-3 py-1.5 text-xs uppercase tracking-widest text-white/80 hover:bg-black/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      >
        {cameOut ? "Back inside" : "Skip"}
      </button>
    </div>
  );
}

/**
 * A sign on the gate post: sound on or off. It sets the House's master sound (the same switch as Sanctum's
 * "All sound"), and turning it on also starts the wind, so you hear what you are choosing.
 */
function GateSoundSign() {
  const pref = useHaunt((s) => s.sound);
  const setSound = useHaunt((s) => s.setSound);
  // Browsers keep audio locked until a click, so "on" is only shown once it can actually be heard.
  const [unlocked, setUnlocked] = React.useState(audioReady);
  const on = pref && unlocked;
  return (
    <button
      type="button"
      data-testid="gate-sound"
      aria-pressed={on}
      onClick={(e) => {
        e.stopPropagation();
        if (on) return setSound(false);
        setUnlocked(unlock());
        setSound(true);
        play("crow", { volume: 0.5, reverb: 0.5, pan: -0.3 });
      }}
      className="gate-sign absolute left-4 top-4 flex items-center gap-2 rounded-sm border border-[#6b4a2a] bg-[#1c120b]/85 px-3 py-1.5 font-display text-xs uppercase tracking-[0.25em] text-[#e6d3b0] shadow-[0_6px_18px_rgba(0,0,0,0.6)] hover:bg-[#2a1b10] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8862a]"
    >
      {on ? <Volume2 className="size-4" aria-hidden /> : <VolumeX className="size-4" aria-hidden />}
      Sound {on ? "on" : "off"}
    </button>
  );
}

/** The painted night, used when the browser cannot draw the 3D walk. */
function PaintedApproach({ gate, onShown }: { gate: boolean; onShown: () => void }) {
  React.useEffect(() => onShown(), [onShown]);
  return gate ? (
    <div className="approach-still h-full w-full">
      <NightScene />
    </div>
  ) : (
    <>
      <div className="approach-zoom h-full w-full">
        <div className="approach-bob h-full w-full">
          <NightScene />
        </div>
      </div>
      <div className="approach-light" />
      <div className="approach-lightning" />
    </>
  );
}
