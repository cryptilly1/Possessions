"use client";

import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import * as React from "react";
import { SceneBoundary } from "@/components/three/SceneBoundary";
import { defeatedFeeders, formatDate, monthsActive } from "@/lib/engine";
import { EPITAPHS } from "@/lib/entrance/layout";
import { useHouse } from "@/lib/repo/house-provider";
import { detectWebGL, useReducedMotion } from "@/lib/three/webgl";
import type { Epitaph } from "./graveyard-3d";

const Graveyard3D = dynamic(() => import("./graveyard-3d"), { ssr: false, loading: () => null });

type Scene = "graveyard" | "house" | "curses" | "fog";

function sceneFor(pathname: string): Scene | null {
  if (pathname === "/graveyard" || pathname.startsWith("/graveyard/")) return "graveyard";
  if (pathname === "/house") return "house";
  if (pathname === "/hexes") return "curses";
  // The Dungeon is its own world and draws its own rooms.
  if (pathname === "/dungeon" || pathname.startsWith("/dungeon/")) return null;
  return "fog";
}

/** Mist that rises from the bottom edge of the window. */
function FogBank({ tall = false }: { tall?: boolean }) {
  return (
    <div aria-hidden className={`fog-bank ${tall ? "fog-bank-tall" : ""}`}>
      <span className="fog-puff fog-puff-a" />
      <span className="fog-puff fog-puff-b" />
      <span className="fog-puff fog-puff-c" />
    </div>
  );
}

const STONES: { x: number; h: number; w: number; kind: "round" | "cross" | "slab" | "obelisk"; lean: number }[] = [
  { x: 40, h: 120, w: 70, kind: "round", lean: -3 },
  { x: 150, h: 160, w: 70, kind: "cross", lean: 2 },
  { x: 260, h: 100, w: 80, kind: "slab", lean: -5 },
  { x: 400, h: 190, w: 54, kind: "obelisk", lean: 1 },
  { x: 520, h: 110, w: 72, kind: "round", lean: 4 },
  { x: 700, h: 150, w: 66, kind: "cross", lean: -2 },
  { x: 820, h: 96, w: 82, kind: "slab", lean: 3 },
  { x: 960, h: 130, w: 70, kind: "round", lean: -4 },
  { x: 1100, h: 180, w: 56, kind: "obelisk", lean: 2 },
  { x: 1210, h: 105, w: 74, kind: "round", lean: 5 },
  { x: 1340, h: 150, w: 66, kind: "cross", lean: -1 },
];

function Stone({ s }: { s: (typeof STONES)[number] }) {
  const base = 300;
  const top = base - s.h;
  const cx = s.x + s.w / 2;
  let shape: React.ReactNode;
  switch (s.kind) {
    case "round":
      shape = <path d={`M${s.x} ${base} V${top + s.w / 2} A${s.w / 2} ${s.w / 2} 0 0 1 ${s.x + s.w} ${top + s.w / 2} V${base} Z`} />;
      break;
    case "slab":
      shape = <rect x={s.x} y={top} width={s.w} height={s.h} rx="4" />;
      break;
    case "obelisk":
      shape = <polygon points={`${s.x},${base} ${s.x + 8},${top + 30} ${cx},${top} ${s.x + s.w - 8},${top + 30} ${s.x + s.w},${base}`} />;
      break;
    case "cross":
      shape = (
        <path
          d={`M${cx - 9} ${base} V${top + 46} H${s.x} V${top + 22} H${cx - 9} V${top} H${cx + 9} V${top + 22} H${s.x + s.w} V${top + 46} H${cx + 9} V${base} Z`}
        />
      );
      break;
  }
  return (
    <g transform={`rotate(${s.lean} ${cx} ${base})`}>
      {shape}
      {s.kind === "round" || s.kind === "slab" ? (
        <g stroke="#2a2340" strokeWidth="3" fill="none" strokeLinecap="round">
          <path d={`M${cx - 14} ${top + s.w / 2 + 14} h28 M${cx - 10} ${top + s.w / 2 + 28} h20`} />
        </g>
      ) : null}
    </g>
  );
}

const subscribeNoop = () => () => {};
let webglCache: boolean | null = null;
const hasWebGL = () => (webglCache ??= detectWebGL());
// Automated browsers get the painted scene unless ?haunt asks for the full one, so tests stay light.
const wants3d = () => hasWebGL() && (navigator.webdriver !== true || new URLSearchParams(location.search).has("haunt"));

/** Your exorcised feeders, newest first, carved on the front row. Sample epitaphs fill the empty stones. */
function useEpitaphs(): Epitaph[] {
  const { snapshot, now } = useHouse();
  return React.useMemo(() => {
    const dead = defeatedFeeders(snapshot)
      .sort((a, b) => (b.defeatedAt ?? "").localeCompare(a.defeatedAt ?? ""))
      .slice(0, 4)
      .map((f) => ({
        id: f.id,
        kicker: "Here lies",
        title: f.name,
        status: `Fed for ${monthsActive(f, now)} months`,
        meta: f.defeatedAt ? `Exorcised ${formatDate(f.defeatedAt)}` : "Exorcised",
      }));
    const fill = EPITAPHS.slice(0, 4 - dead.length).map((e, i) => ({ ...e, id: `sample-${i}` }));
    return [...dead, ...fill];
  }, [snapshot, now]);
}

function GraveyardScene() {
  const webgl = React.useSyncExternalStore(subscribeNoop, wants3d, () => false);
  const reduced = useReducedMotion();
  const epitaphs = useEpitaphs();
  const [failed, setFailed] = React.useState(false);
  if (webgl && !failed) {
    return (
      <div className="scenery scenery-graveyard scenery-graveyard-3d" data-testid="scenery-graveyard" data-mode="3d" aria-hidden>
        <SceneBoundary onError={() => setFailed(true)}>
          <Graveyard3D epitaphs={epitaphs} reducedMotion={reduced} />
        </SceneBoundary>
      </div>
    );
  }
  return (
    <div className="scenery scenery-graveyard" data-testid="scenery-graveyard" data-mode="flat" aria-hidden>
      <svg viewBox="0 0 1440 320" preserveAspectRatio="xMidYMax slice" className="h-full w-full" focusable="false">
        <defs>
          <linearGradient id="gy-ground" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#14101e" />
            <stop offset="1" stopColor="#07050c" />
          </linearGradient>
        </defs>
        <g stroke="#05040a" strokeWidth="5" strokeLinecap="round" fill="none" opacity="0.9">
          <path d="M1290 300 V150 M1290 200 L1240 150 M1290 170 L1340 120 M1240 150 L1215 120 M1340 120 L1370 95 M1290 150 L1280 100" />
        </g>
        <g fill="#1d1830" stroke="#33294d" strokeWidth="2">
          {STONES.map((s) => (
            <Stone key={s.x} s={s} />
          ))}
        </g>
        <path d="M0 300 C200 284 380 306 620 296 C880 286 1100 306 1440 292 V320 H0 Z" fill="url(#gy-ground)" />
        <g fill="#0b0814">
          <path d="M480 304 q36 -26 72 0 Z M930 306 q30 -22 60 0 Z" />
        </g>
      </svg>
      <div className="wisp wisp-a" />
      <div className="wisp wisp-b" />
      <FogBank tall />
    </div>
  );
}

function HouseScene() {
  return (
    <div className="scenery scenery-house" data-testid="scenery-house" aria-hidden>
      {/* The moon and its branch now sit at the top of the House page itself (HouseMoon), so they scroll away. */}
      <FogBank />
    </div>
  );
}

function CursesScene() {
  const web = (
    <g stroke="#cfc8e8" strokeWidth="1" fill="none" opacity="0.5">
      <path d="M0 0 L180 0 M0 0 L170 70 M0 0 L120 130 M0 0 L60 175 M0 0 L0 180" />
      <path d="M45 0 Q40 40 0 45 M90 0 Q80 80 0 90 M135 0 Q115 115 0 135 M175 0 Q150 150 0 175" />
    </g>
  );
  return (
    <div className="scenery scenery-curses" data-testid="scenery-curses" aria-hidden>
      <svg viewBox="0 0 180 180" className="web web-tr" focusable="false">
        {web}
      </svg>
      <div className="spider-thread">
        <svg viewBox="0 0 40 44" className="spider" focusable="false">
          <g fill="#05040a">
            <ellipse cx="20" cy="30" rx="8" ry="9" />
            <circle cx="20" cy="19" r="5" />
          </g>
          <g stroke="#05040a" strokeWidth="2" fill="none" strokeLinecap="round">
            <path d="M13 26 L3 22 L1 30 M13 31 L4 36 M27 26 L37 22 L39 30 M27 31 L36 36" />
          </g>
          <circle cx="18" cy="18" r="1.2" fill="var(--blood)" />
          <circle cx="22" cy="18" r="1.2" fill="var(--blood)" />
        </svg>
      </div>
      <FogBank />
    </div>
  );
}

/** A themed backdrop behind the page content. Decorative only. */
export function Scenery() {
  const scene = sceneFor(usePathname());
  if (!scene) return null;
  switch (scene) {
    case "graveyard":
      return <GraveyardScene />;
    case "house":
      return <HouseScene />;
    case "curses":
      return <CursesScene />;
    case "fog":
      return (
        <div className="scenery" data-testid="scenery-fog" aria-hidden>
          <FogBank />
        </div>
      );
  }
}
