import { create } from "zustand";
import { cue, readSoundPref, readWindLevel, setSoundEnabled, setWindLevel, startAmbient, stopAmbient, unlock, type WindLevel } from "./audio";

/**
 * Fright level controls every scare. Calm is a plain app. Haunted is the default.
 * Terrifying fires scares more often and with more bats.
 */
export type FrightLevel = "calm" | "haunted" | "terrifying";
export const FRIGHT_LEVELS: FrightLevel[] = ["calm", "haunted", "terrifying"];

export const FRIGHT_KEY = "possession:fright";
export const APPROACH_KEY = "possession:approach";

export type BurstKind = "enter" | "dungeon" | "scare" | "cross";

/** One bat. Numbers are in vw/vh so the flight scales with the screen. */
export interface Bat {
  id: number;
  kind: "fly" | "cross";
  /** Start position, percent of the screen. */
  x: number;
  y: number;
  /** Flight vector in vw / vh, and the final scale. */
  dx: number;
  dy: number;
  scale: number;
  rot: number;
  delay: number;
  dur: number;
  flip: boolean;
}

let nextId = 1;
const rand = (min: number, max: number) => min + Math.random() * (max - min);

/** Bats that burst out of the middle of the screen toward the viewer. */
function flyOut(count: number): Bat[] {
  return Array.from({ length: count }, () => {
    const angle = rand(0, Math.PI * 2);
    return {
      id: nextId++,
      kind: "fly" as const,
      x: rand(38, 62),
      y: rand(38, 62),
      dx: Math.cos(angle) * rand(60, 120),
      dy: Math.sin(angle) * rand(50, 100),
      scale: rand(5, 11),
      rot: rand(-35, 35),
      delay: rand(0, 0.55),
      dur: rand(1.1, 1.8),
      flip: Math.cos(angle) < 0,
    };
  });
}

/** A small flock that crosses the screen. */
function crossing(count: number): Bat[] {
  const flip = Math.random() < 0.5;
  return Array.from({ length: count }, () => ({
    id: nextId++,
    kind: "cross" as const,
    x: 0,
    y: rand(6, 55),
    dx: 0,
    dy: rand(-6, 6),
    scale: rand(0.7, 1.5),
    rot: 0,
    delay: rand(0, 1.6),
    dur: rand(6.5, 10),
    flip,
  }));
}

export function makeBurst(kind: BurstKind, level: FrightLevel): Bat[] {
  const heavy = level === "terrifying";
  switch (kind) {
    case "cross":
      return crossing(heavy ? 8 : 5);
    case "enter":
      return flyOut(heavy ? 18 : 12);
    case "dungeon":
    case "scare":
      return flyOut(heavy ? 22 : 14);
  }
}

/** "returning" is stepping back outside: the walk in reverse, ending at the gate. */
export type ApproachPhase = "idle" | "gate" | "walking" | "returning" | "leaving" | "done";

/** What a jumpscare is about, and the easy next step shown the moment it ends. */
export interface Scare {
  id: number;
  reason: "curse" | "idle" | "test" | "dungeon" | "mirror" | "mary";
  title: string;
  body: string;
  action?: { label: string; href?: string };
}
export type ScareInput = Omit<Scare, "id">;

/** At most one unrequested jumpscare in this window. */
export const SCARE_COOLDOWN_MS = 120_000;

interface HauntState {
  level: FrightLevel;
  /** The device asks for less motion. Nothing flies. */
  reduced: boolean;
  /** Browser automation (Playwright) opens pages without scares, unless the URL has ?haunt=1. */
  automated: boolean;
  ready: boolean;
  /** The walk up to the House. Plays the first time this browser opens the app. */
  approach: ApproachPhase;
  bats: Bat[];
  sound: boolean;
  /** How loud the background wind is. Only the wind. */
  wind: WindLevel;
  setWind: (level: WindLevel) => void;
  scare: Scare | null;
  /** The idle scare is building: heartbeat, darkening. Moving cancels it. */
  creeping: boolean;
  lastScareAt: number;
  /** Increments with every burst so the overlay restarts its animation. */
  burstKey: number;
  /** A one-shot red vignette that goes with a scare. */
  flashKey: number;
  init: () => void;
  setLevel: (level: FrightLevel) => void;
  burst: (kind: BurstKind, opts?: { force?: boolean }) => void;
  /** Ends the walk. The door opens and bats pour out, unless the visitor skipped. */
  leaveApproach: (skipped: boolean) => void;
  finishApproach: () => void;
  /** Sanctum's "Replay the approach". Plays on request, whatever the fright level. */
  replayApproach: () => void;
  /** Back out of the House to the gate. From there you can walk in again, or skip straight back. */
  stepOutside: () => void;
  /** The reverse walk reached the gate (or was skipped to it). */
  arriveOutside: () => void;
  clearBats: () => void;
  setSound: (on: boolean) => void;
  /** The click that opens the House. Unlocks audio and starts the walk. */
  enterHouse: () => void;
  jumpscare: (s: ScareInput, opts?: { force?: boolean }) => boolean;
  endScare: () => void;
  setCreeping: (on: boolean) => void;
}

export const hauntEnabled = (s: Pick<HauntState, "ready" | "level" | "reduced" | "automated">) =>
  s.ready && s.level !== "calm" && !s.reduced && !s.automated;

function readLevel(): FrightLevel {
  try {
    const v = window.localStorage.getItem(FRIGHT_KEY);
    if (v === "calm" || v === "haunted" || v === "terrifying") return v;
  } catch {
    // Storage can be blocked. Fall through to the default.
  }
  return "haunted";
}

let initialised = false;

export const useHaunt = create<HauntState>((set, get) => ({
  level: "haunted",
  reduced: false,
  automated: false,
  ready: false,
  approach: "idle",
  bats: [],
  sound: true,
  wind: "medium",
  setWind: (level) => {
    setWindLevel(level);
    set({ wind: level });
  },
  scare: null,
  creeping: false,
  lastScareAt: 0,
  burstKey: 0,
  flashKey: 0,

  init: () => {
    if (initialised || typeof window === "undefined") return;
    initialised = true;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    mq.addEventListener("change", () => set({ reduced: mq.matches }));
    const forced = new URLSearchParams(window.location.search).has("haunt");
    const next = { level: readLevel(), reduced: mq.matches, automated: navigator.webdriver === true && !forced, ready: true };
    let seen = false;
    try {
      seen = window.localStorage.getItem(APPROACH_KEY) === "1";
    } catch {
      seen = false;
    }
    // The login page walks you in itself. The sample store and shared certificates show no haunt layer,
    // so the walk is kept for the first real visit to the House.
    const path = window.location.pathname;
    const elsewhere = path.startsWith("/login") || path.startsWith("/demo-store") || path.startsWith("/certificate");
    const play = hauntEnabled(next) && !seen && !elsewhere;
    if (play) {
      try {
        window.localStorage.setItem(APPROACH_KEY, "1");
      } catch {
        // Without storage the walk may repeat on the next visit. Harmless.
      }
    } else {
      document.documentElement.removeAttribute("data-approach");
    }
    set({ ...next, sound: readSoundPref(), wind: readWindLevel(), approach: play ? "gate" : "done" });
    // Any first click or key unlocks audio, so ambience can start even when the approach is skipped.
    const first = () => {
      window.removeEventListener("pointerdown", first, true);
      window.removeEventListener("keydown", first, true);
      if (unlock() && hauntEnabled(get())) startAmbient();
    };
    window.addEventListener("pointerdown", first, true);
    window.addEventListener("keydown", first, true);
  },

  leaveApproach: (skipped) => {
    const ph = get().approach;
    if (ph !== "walking" && !(ph === "gate" && skipped)) return;
    if (typeof document !== "undefined") document.documentElement.removeAttribute("data-approach");
    set({ approach: "leaving" });
    if (!skipped) get().burst("enter", { force: true });
  },

  finishApproach: () => set({ approach: "done" }),

  replayApproach: () => {
    if (get().approach === "walking" || get().approach === "returning" || get().approach === "leaving") return;
    unlock();
    set({ approach: "walking" });
  },

  stepOutside: () => {
    const ph = get().approach;
    if (ph !== "done" && ph !== "idle") return;
    unlock();
    set({ approach: "returning" });
  },

  arriveOutside: () => {
    if (get().approach === "returning") set({ approach: "gate" });
  },

  enterHouse: () => {
    if (get().approach !== "gate") return;
    unlock();
    set({ approach: "walking" });
  },

  setSound: (on) => {
    setSoundEnabled(on);
    set({ sound: on });
    if (on && hauntEnabled(get())) startAmbient();
    if (!on) stopAmbient();
  },

  jumpscare: (input, opts) => {
    const st = get();
    if (st.scare) return false;
    // A jumpscare is fast motion. Reduced motion and Calm never get one, even on request.
    if (!st.ready || st.reduced || st.level === "calm") return false;
    if (!opts?.force) {
      if (st.automated) return false;
      if (Date.now() - st.lastScareAt < SCARE_COOLDOWN_MS) return false;
    }
    set({ scare: { ...input, id: Date.now() }, lastScareAt: Date.now(), creeping: false });
    return true;
  },

  endScare: () => set({ scare: null }),
  setCreeping: (creeping) => set({ creeping }),

  setLevel: (level) => {
    try {
      window.localStorage.setItem(FRIGHT_KEY, level);
    } catch {
      // Not saved, still applied for this visit.
    }
    set({ level });
  },

  burst: (kind, opts) => {
    const s = get();
    const allowed = opts?.force ? s.ready && !s.reduced && s.level !== "calm" : hauntEnabled(s);
    if (!allowed) return;
    if (kind === "cross") cue.batCross();
    else cue.batBurst();
    set((cur) => ({
      bats: makeBurst(kind, cur.level),
      burstKey: cur.burstKey + 1,
      flashKey: kind === "cross" ? cur.flashKey : cur.flashKey + 1,
    }));
  },

  clearBats: () => set({ bats: [] }),
}));

/** Test seam: lets unit tests start from a clean store. */
export function resetHauntForTests() {
  initialised = false;
  useHaunt.setState({ level: "haunted", reduced: false, automated: false, ready: false, approach: "idle", bats: [], burstKey: 0, flashKey: 0, scare: null, creeping: false, lastScareAt: 0, sound: true });
}
