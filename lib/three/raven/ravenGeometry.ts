// Adapted from Witness (Evidence Time Machine), MIT License, Copyright (c) 2026 Evidence Time Machine contributors.
import { BufferGeometry, ConeGeometry, Float32BufferAttribute, SphereGeometry } from 'three'

// A procedural low-poly raven, about 0.5 units long, facing +Z, feet at y = 0.
// Wings are separate geometries so they can be hinged at the shoulder and flapped.

export interface RavenParts {
  body: BufferGeometry
  head: BufferGeometry
  beak: BufferGeometry
  tail: BufferGeometry
  /** Left wing, hinge at the origin, extending along -X. The right wing is the same mirrored. */
  wing: BufferGeometry
  eye: BufferGeometry
  legs: BufferGeometry
}

/** Shoulder hinge positions, relative to the bird. */
export const WING_HINGE = { x: 0.07, y: 0.24, z: 0.03 }
export const HEAD_POS = { x: 0, y: 0.33, z: 0.17 }

function fromTriangles(points: number[][]): BufferGeometry {
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(points.flat(), 3))
  g.computeVertexNormals()
  return g
}

/** A feathered wing: a fan of triangles with a ragged trailing edge of primary feathers. */
function wingGeometry(): BufferGeometry {
  const span = 0.42
  const tris: number[][] = []
  const root = [0, 0, 0.05]
  const rootBack = [0, 0, -0.07]
  // Leading edge from shoulder to tip, slightly arched.
  const lead = [0, 0.2, 0.42, 0.7, 1].map((t) => [-span * t, 0.03 * Math.sin(t * Math.PI), 0.06 - 0.05 * t])
  // Trailing edge: feather tips, longer toward the outer wing.
  const fingers = 7
  const trail: number[][] = []
  for (let i = 0; i <= fingers; i++) {
    const t = i / fingers
    const notch = i % 2 === 0 ? 0 : 0.035
    trail.push([-span * (0.12 + 0.88 * t), -0.005, -0.08 - 0.1 * Math.sin(t * Math.PI * 0.85) + notch])
  }
  // Root triangles.
  tris.push(root, lead[1]!, rootBack)
  tris.push(rootBack, lead[1]!, trail[0]!)
  // Fan between leading and trailing edges.
  for (let i = 0; i < fingers; i++) {
    const l = lead[Math.min(lead.length - 1, 1 + Math.floor((i / fingers) * (lead.length - 1)))]!
    tris.push(l, trail[i + 1]!, trail[i]!)
  }
  for (let i = 1; i < lead.length - 1; i++) {
    const t = trail[Math.min(fingers, Math.round((i / (lead.length - 1)) * fingers))]!
    tris.push(lead[i]!, lead[i + 1]!, t)
  }
  // Double-sided by duplicating with reversed winding, so normals work from below too.
  const back = tris.map((p) => [...p]).reverse()
  return fromTriangles([...tris, ...back])
}

function tailGeometry(): BufferGeometry {
  const tris: number[][] = []
  const base = [0, 0.18, -0.12]
  const n = 5
  for (let i = 0; i < n; i++) {
    const a = -0.07 + (0.14 * i) / n
    const b = -0.07 + (0.14 * (i + 1)) / n
    tris.push(base, [a, 0.14, -0.36], [b, 0.14, -0.34 + (i % 2) * 0.03])
  }
  const back = tris.map((p) => [...p]).reverse()
  return fromTriangles([...tris, ...back])
}

export function makeRavenParts(): RavenParts {
  const body = new SphereGeometry(0.11, 10, 8)
  body.scale(0.9, 0.85, 1.6)
  body.rotateX(-0.35)
  body.translate(0, 0.2, 0)
  const head = new SphereGeometry(0.065, 10, 8)
  head.scale(0.9, 0.95, 1.1)
  const beak = new ConeGeometry(0.025, 0.1, 6)
  beak.rotateX(Math.PI / 2)
  beak.translate(0, -0.01, 0.1)
  const eye = new SphereGeometry(0.012, 6, 4)
  const legs = fromTriangles([
    [-0.03, 0.1, 0],
    [-0.025, 0, 0.01],
    [-0.035, 0, 0.01],
    [0.03, 0.1, 0],
    [0.035, 0, 0.01],
    [0.025, 0, 0.01],
  ])
  return { body, head, beak, tail: tailGeometry(), wing: wingGeometry(), eye, legs }
}

export function disposeRavenParts(p: RavenParts) {
  Object.values(p).forEach((g) => g.dispose())
}

/** Wing angle (radians, positive = up) for a flap phase in [0, 1). Perched wings are folded. */
export function wingAngle(flying: boolean, phase: number): number {
  if (!flying) return -1.25
  return 0.15 + 0.75 * Math.sin(phase * Math.PI * 2)
}
