import type { Keyframe, Pose } from "@/lib/three/camera-director";
import type { TombstoneVariant } from "@/lib/three/geometry/tombstoneShapes";
import { hashString, mulberry32 } from "@/lib/three/prng";

/**
 * The walk up to the House, as data. The path runs down -Z: gate at z = 8, graves on both sides,
 * porch steps at z = -8, the front door at z = -10.2, the foyer behind it.
 */
export const GATE_Z = 8.4;
export const PATH_HALF = 1.35;
export const HOUSE = {
  frontZ: -10.2,
  width: 11,
  depth: 9,
  wallHeight: 6.6,
  ridge: 10.4,
  door: { width: 1.5, height: 2.7, x: 0 },
  porch: { depth: 2.6, height: 0.6, roof: 3.5 },
  tower: { x: -6.2, radius: 1.9, height: 9.4, cap: 14.6 },
} as const;
export const FOYER = { depth: 9, width: 8, height: 5.2 } as const;

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Ground height: flat on the path and in front of the House, rolling among the graves, rising behind. */
export function heightAt(x: number, z: number): number {
  const rolling = 0.32 * Math.sin(x * 0.31 + 1.7) * Math.cos(z * 0.27) + 0.14 * Math.sin(x * 0.9 + z * 0.6);
  const offPath = smooth(PATH_HALF + 0.4, PATH_HALF + 3.5, Math.abs(x));
  const yard = 1 - smooth(-13, -8.5, z) * (1 - smooth(5, 9, Math.abs(x)));
  const hill = Math.max(0, -z - 26) * 0.22 + Math.max(0, Math.abs(x) - 18) * 0.18;
  return rolling * offPath * yard + hill;
}

export interface Plot {
  id: string;
  position: [number, number, number];
  rotationY: number;
  lean: number;
  scale: number;
  variant: TombstoneVariant;
  kind: "stone" | "cross";
  tint: number;
}

const VARIANTS: TombstoneVariant[] = ["slab", "arch", "tablet", "obelisk"];

/** Rows of graves either side of the path, a little out of line, the way old graveyards are. */
export function placePlots(): Plot[] {
  const rand = mulberry32(1313);
  const plots: Plot[] = [];
  const rows = [6.2, 3.6, 1.0, -1.6, -4.2];
  const cols = [3.3, 5.9, 8.6, 11.4, 14.2];
  for (const z0 of rows)
    for (const side of [-1, 1])
      for (const c of cols) {
        if (rand() < 0.16) continue; // gaps where graves have sunk away
        const x = side * (c + (rand() - 0.5) * 0.9);
        const z = z0 + (rand() - 0.5) * 0.9;
        const id = `g:${side}:${c}:${z0}`;
        const h = hashString(id);
        plots.push({
          id,
          position: [x, heightAt(x, z) - 0.05 - rand() * 0.12, z],
          rotationY: (side < 0 ? 0.18 : -0.18) + (rand() - 0.5) * 0.3,
          lean: (rand() - 0.5) * 0.22,
          scale: 0.5 + rand() * 0.28,
          variant: VARIANTS[h % VARIANTS.length],
          kind: rand() < 0.18 ? "cross" : "stone",
          tint: rand(),
        });
      }
  return plots;
}

/**
 * The stones nearest the path are readable. These are the House's own dead: the subscriptions
 * people forget. No real names, no real graves.
 */
export const EPITAPHS = [
  { kicker: "Here lies", title: "A Free Trial", status: "It was never free", meta: "Signed up 2024 · Charged 2024" },
  { kicker: "In memory of", title: "The Gym Membership", status: "Used twice. Paid for 41 months", meta: "Rest, at last" },
  { kicker: "Here lies", title: "Premium Cable", status: "Outlived by everything", meta: "Cancelled after one long phone call" },
  { kicker: "Beloved", title: "Cloud Storage Upgrade", status: "Stored one photo", meta: "Taken from us at renewal" },
] as const;

/** Which plots carry an epitaph: the four front-row stones closest to the path. */
export function epitaphPlots(plots: Plot[]): Plot[] {
  return plots
    .filter((p) => p.kind === "stone" && Math.abs(p.position[0]) < 4.4 && p.position[2] > -2.5)
    .sort((a, b) => b.position[2] - a.position[2])
    .slice(0, EPITAPHS.length);
}

export interface TreeSpot {
  position: [number, number, number];
  rotation: number;
  scale: number;
  shape: number;
}

export function placeTrees(): TreeSpot[] {
  const spots: [number, number, number][] = [
    [-6.8, 0, 10.6, ],
    [8.2, 0, 11.4],
    [-16, 0, 4],
    [17, 0, 1.5],
    [-12.5, 0, -8.5],
    [13.5, 0, -12],
    [-19, 0, -16],
    [21, 0, -20],
    [-9, 0, -22],
    [10, 0, -25],
  ];
  const rand = mulberry32(77);
  return spots.map(([x, , z], i) => ({ position: [x, heightAt(x, z), z], rotation: rand() * Math.PI * 2, scale: 1.25 + rand() * 0.6, shape: i % 4 }));
}

export function placePumpkins() {
  const spots: [number, number, number, number][] = [
    [-1.85, 7.2, 0.5, 0.4],
    [1.9, 6.6, -0.4, 0.34],
    [-1.9, 2.4, 0.9, 0.3],
    [1.95, -1.2, -0.8, 0.38],
    [-1.95, -5.4, 0.2, 0.33],
    [-1.25, -7.95 + 0.1, 0.3, 0.3],
    [1.3, -7.6, -0.3, 0.36],
    [4.2, 4.6, 1.2, 0.3],
    [-6.6, -0.4, 2.0, 0.28],
    // Two lanterns on the ground outside the gate, in view while you wait.
    [-2.8, 11.2, 0.7, 0.44],
    [3.0, 12.2, -0.6, 0.4],
  ];
  return spots.map(([x, z, ry, s]) => {
    const onSteps = z < -7.4;
    return { x, y: onSteps ? HOUSE.porch.height * (z < -7.8 ? 0.66 : 0.33) : heightAt(x, z), z, rotationY: ry, scale: s };
  });
}

/** Where the walk starts, waiting at the gate. */
export const GATE_POSE: Pose = { position: [0, 1.8, 17.5], target: [0, 4.2, -12] };

/** Through the gate, between the graves, up the steps, in through the door. */
export const WALK: Keyframe[] = [
  { pose: { position: [0, 1.72, 10.2], target: [0, 3.6, -12] }, duration: 1.9 },
  { pose: { position: [0, 1.75, 2.4], target: [0, 3.2, -12] }, duration: 2.3 },
  { pose: { position: [0, 2.15, -6.6], target: [0, 2.0, -14] }, duration: 2.1 },
  { pose: { position: [0, 1.85, -11.7], target: [0, 2.55, -20] }, duration: 1.9 },
];

/** Where the walk ends: just inside the front door. */
export const INSIDE_POSE: Pose = WALK[WALK.length - 1].pose;
/**
 * Stepping outside: the walk played backwards. The camera keeps facing the House and backs out through
 * the door, down the path and out of the gate, the way a film runs in reverse.
 */
export const RETURN: Keyframe[] = [
  ...WALK.slice(0, -1)
    .map((k, i) => ({ pose: k.pose, duration: WALK[i + 1].duration }))
    .reverse(),
  { pose: GATE_POSE, duration: WALK[0].duration },
];
export const RETURN_CUES = {
  doorCloses: 1.4,
  gateCloses: RETURN.reduce((t, k) => t + k.duration, 0) - 0.9,
};
/** Seconds from the start of the walk at which things happen. */
export const WALK_CUES = {
  gateOpens: 0.15,
  ravenTakesOff: 0.4,
  lightning: 2.9,
  doorOpens: 5.0,
  inside: WALK.reduce((t, k) => t + k.duration, 0),
};

export const WALK_SECONDS = WALK_CUES.inside;
