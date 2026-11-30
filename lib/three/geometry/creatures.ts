// Adapted from Witness (Evidence Time Machine), MIT License, Copyright (c) 2026 Evidence Time Machine contributors.
import { BoxGeometry, BufferGeometry, Color, ConeGeometry, CylinderGeometry, Euler, Float32BufferAttribute, Matrix4, Quaternion, Shape, ShapeGeometry, SphereGeometry, TorusGeometry, Vector3 } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

// Small procedural creatures and remains for the chamber and the graveyard: skulls, bones, bats and spiders.
// Each is merged into one geometry with vertex colours, so a whole room of them is one instanced draw call.

function tinted(g: BufferGeometry, hex: string): BufferGeometry {
  const c = new Color(hex)
  const n = g.getAttribute('position').count
  const cols = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) cols.set([c.r, c.g, c.b], i * 3)
  g.setAttribute('color', new Float32BufferAttribute(cols, 3))
  return g
}

function placed(g: BufferGeometry, pos: [number, number, number], scale: [number, number, number] = [1, 1, 1], rot: [number, number, number] = [0, 0, 0]): BufferGeometry {
  const q = new Quaternion().setFromEuler(new Euler(rot[0], rot[1], rot[2]))
  g.applyMatrix4(new Matrix4().compose(new Vector3(...pos), q, new Vector3(...scale)))
  return g
}

function merge(parts: BufferGeometry[]): BufferGeometry {
  const g = mergeGeometries(parts, false)
  parts.forEach((p) => p.dispose())
  if (!g) throw new Error('Could not merge creature geometry')
  g.computeBoundingSphere()
  return g
}

export const BONE_COLOR = '#cdbf9e'
const SOCKET = '#140d09'

/** A human skull about 0.22 m long, resting on y = 0, face towards +Z. */
export function makeSkullGeometry(): BufferGeometry {
  return merge([
    tinted(placed(new SphereGeometry(0.1, 16, 12), [0, 0.1, 0], [0.9, 0.86, 1.08]), BONE_COLOR),
    // Cheekbones and upper jaw.
    tinted(placed(new BoxGeometry(0.13, 0.06, 0.08), [0, 0.052, 0.055]), BONE_COLOR),
    // Lower jaw, a little open.
    tinted(placed(new BoxGeometry(0.1, 0.028, 0.075), [0, 0.016, 0.062], [1, 1, 1], [-0.12, 0, 0]), BONE_COLOR),
    // Eye sockets and nose: dark shapes pushed into the face.
    tinted(placed(new SphereGeometry(0.029, 10, 8), [-0.037, 0.093, 0.09], [1, 0.9, 0.7]), SOCKET),
    tinted(placed(new SphereGeometry(0.029, 10, 8), [0.037, 0.093, 0.09], [1, 0.9, 0.7]), SOCKET),
    tinted(placed(new ConeGeometry(0.014, 0.03, 3), [0, 0.06, 0.1], [1, 1, 0.6], [Math.PI, 0, 0]), SOCKET),
    // The gap between the teeth.
    tinted(placed(new BoxGeometry(0.085, 0.007, 0.01), [0, 0.031, 0.097]), SOCKET),
  ])
}

/** A long bone about 0.34 m, lying along X on y = 0. */
export function makeBoneGeometry(): BufferGeometry {
  return merge([
    tinted(placed(new CylinderGeometry(0.013, 0.015, 0.28, 7), [0, 0.022, 0], [1, 1, 1], [0, 0, Math.PI / 2]), BONE_COLOR),
    tinted(placed(new SphereGeometry(0.023, 8, 6), [-0.15, 0.024, 0.013]), BONE_COLOR),
    tinted(placed(new SphereGeometry(0.023, 8, 6), [-0.15, 0.024, -0.013]), BONE_COLOR),
    tinted(placed(new SphereGeometry(0.022, 8, 6), [0.15, 0.024, 0.012]), BONE_COLOR),
    tinted(placed(new SphereGeometry(0.022, 8, 6), [0.15, 0.024, -0.012]), BONE_COLOR),
  ])
}

const BAT = '#3b2b25'

/** A bat's body, head and ears. Facing +Z, about 0.17 m long. */
export function makeBatBodyGeometry(): BufferGeometry {
  return merge([
    tinted(placed(new SphereGeometry(0.04, 10, 8), [0, 0, 0], [0.85, 0.75, 1.6]), BAT),
    tinted(placed(new SphereGeometry(0.028, 10, 8), [0, 0.012, 0.068]), BAT),
    tinted(placed(new ConeGeometry(0.011, 0.034, 4), [-0.014, 0.04, 0.072], [1, 1, 1], [0, 0, 0.25]), BAT),
    tinted(placed(new ConeGeometry(0.011, 0.034, 4), [0.014, 0.04, 0.072], [1, 1, 1], [0, 0, -0.25]), BAT),
  ])
}

/**
 * One bat wing, flat in the XZ plane: the root is at the origin, the span runs along +X and the leading
 * edge faces +Z. The trailing edge is scalloped between the finger bones. Mirror it for the left wing.
 */
export function makeBatWingGeometry(): BufferGeometry {
  const s = new Shape()
  s.moveTo(0, 0.035)
  s.quadraticCurveTo(0.12, 0.07, 0.27, 0.02)
  s.quadraticCurveTo(0.23, -0.02, 0.21, -0.06)
  s.quadraticCurveTo(0.17, -0.03, 0.14, -0.075)
  s.quadraticCurveTo(0.1, -0.035, 0.065, -0.07)
  s.quadraticCurveTo(0.035, -0.035, 0, -0.045)
  s.lineTo(0, 0.035)
  const g = new ShapeGeometry(s, 6)
  g.rotateX(Math.PI / 2)
  g.computeBoundingSphere()
  return tinted(g, BAT)
}

/** A bat's two eyes, placed to match the body. Drawn with an unlit glowing material. */
export function makeBatEyesGeometry(): BufferGeometry {
  return merge([tinted(placed(new SphereGeometry(0.009, 6, 5), [-0.012, 0.022, 0.09]), '#ff3b1f'), tinted(placed(new SphereGeometry(0.009, 6, 5), [0.012, 0.022, 0.09]), '#ff3b1f')])
}

const SPIDER = '#110b09'

/** A spider flat in the XY plane (as if sitting on a vertical web), back towards +Z, about 0.16 m across. */
export function makeSpiderGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [tinted(placed(new SphereGeometry(0.022, 8, 6), [0, 0.02, 0.01]), SPIDER), tinted(placed(new SphereGeometry(0.034, 10, 8), [0, -0.035, 0.014], [1, 1.2, 0.8]), SPIDER)]
  for (const side of [-1, 1])
    for (let k = 0; k < 4; k++) {
      const a = side * (0.5 + k * 0.38)
      const dir = new Vector3(Math.sin(a), Math.cos(a), 0)
      const len = 0.07 + (k === 0 || k === 3 ? 0.012 : 0)
      const g = new CylinderGeometry(0.0035, 0.005, len, 4)
      const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), dir)
      g.applyMatrix4(new Matrix4().compose(dir.clone().multiplyScalar(len / 2 + 0.012).add(new Vector3(0, 0.02, 0.012)), q, new Vector3(1, 1, 1)))
      parts.push(tinted(g, SPIDER))
    }
  return merge(parts)
}

/**
 * A skeleton slumped against a wall: sitting on y = 0 with its back to -Z, legs stretched out towards +Z,
 * head dropped forward and to one side. About 0.95 m tall sitting.
 */
export function makeSlumpedSkeletonGeometry(): BufferGeometry {
  const bone = (from: [number, number, number], to: [number, number, number], r: number) => {
    const a = new Vector3(...from)
    const b = new Vector3(...to)
    const len = a.distanceTo(b)
    const g = new CylinderGeometry(r * 0.85, r, len, 6)
    const q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), b.clone().sub(a).normalize())
    g.applyMatrix4(new Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, new Vector3(1, 1, 1)))
    return tinted(g, BONE_COLOR)
  }
  const knob = (p: [number, number, number], r: number) => tinted(placed(new SphereGeometry(r, 8, 6), p), BONE_COLOR)
  const parts: BufferGeometry[] = [
    // Pelvis and spine, leaning back against the wall.
    tinted(placed(new BoxGeometry(0.3, 0.12, 0.16), [0, 0.1, 0]), BONE_COLOR),
    bone([0, 0.14, -0.02], [0, 0.62, -0.12], 0.022),
  ]
  // Ribcage: open rings stacked up the spine.
  for (let k = 0; k < 5; k++) {
    const y = 0.32 + k * 0.065
    const z = -0.06 - k * 0.012
    const r = 0.13 - Math.abs(k - 1.5) * 0.012
    const ring = new TorusGeometry(r, 0.009, 4, 14, Math.PI * 1.55)
    ring.rotateX(Math.PI / 2)
    ring.rotateY(Math.PI / 2 + Math.PI * 0.225)
    parts.push(tinted(placed(ring, [0, y, z + r * 0.75], [1, 1, 0.75]), BONE_COLOR))
  }
  // Shoulders, arms hanging to the floor.
  parts.push(bone([-0.17, 0.6, -0.1], [0.17, 0.6, -0.1], 0.016))
  for (const s of [-1, 1]) {
    parts.push(bone([s * 0.18, 0.6, -0.1], [s * 0.23, 0.33, -0.02], 0.02), bone([s * 0.23, 0.33, -0.02], [s * 0.27, 0.06, 0.12], 0.016), knob([s * 0.28, 0.03, 0.15], 0.03))
    // Legs: thighs out along the floor, one knee raised.
    const knee: [number, number, number] = s < 0 ? [s * 0.12, 0.26, 0.38] : [s * 0.16, 0.06, 0.42]
    parts.push(bone([s * 0.1, 0.09, 0.04], knee, 0.026), knob(knee, 0.033), bone(knee, s < 0 ? [s * 0.13, 0.03, 0.72] : [s * 0.2, 0.03, 0.82], 0.022))
    parts.push(tinted(placed(new BoxGeometry(0.07, 0.03, 0.15), s < 0 ? [s * 0.13, 0.015, 0.78] : [s * 0.2, 0.015, 0.88]), BONE_COLOR))
  }
  // The skull, dropped forward and to the side.
  const skull = makeSkullGeometry()
  skull.applyMatrix4(new Matrix4().compose(new Vector3(0.04, 0.63, -0.06), new Quaternion().setFromEuler(new Euler(0.55, 0.25, -0.3)), new Vector3(1.15, 1.15, 1.15)))
  parts.push(skull)
  return merge(parts)
}

/** Pumpkin body proportions: radius 0.5, squashed to 0.72 tall. Resting on y = 0, face towards +Z. */
export const PUMPKIN = { radius: 0.5, squash: 0.72, ribs: 8 } as const
const pumpkinRadiusAt = (theta: number) => PUMPKIN.radius * (1 - 0.09 * (0.5 - 0.5 * Math.cos(PUMPKIN.ribs * theta)))

/** A ribbed pumpkin with a crooked stem. Vertex colours: orange body, darker in the grooves. */
export function makePumpkinGeometry(): BufferGeometry {
  const body = new SphereGeometry(PUMPKIN.radius, 40, 22)
  const pos = body.getAttribute('position')
  const cols = new Float32Array(pos.count * 3)
  const light = new Color('#d9731f')
  const dark = new Color('#7a3410')
  const c = new Color()
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const theta = Math.atan2(x, z)
    const groove = 0.5 - 0.5 * Math.cos(PUMPKIN.ribs * theta)
    const k = pumpkinRadiusAt(theta) / PUMPKIN.radius
    // Flatter at the top and bottom, like a real pumpkin.
    const yy = y * PUMPKIN.squash * (1 - 0.12 * Math.pow(Math.abs(y) / PUMPKIN.radius, 3))
    pos.setXYZ(i, x * k, yy + PUMPKIN.radius * PUMPKIN.squash, z * k)
    c.copy(light).lerp(dark, groove * 0.55 + Math.max(0, -y / PUMPKIN.radius) * 0.25)
    cols.set([c.r, c.g, c.b], i * 3)
  }
  body.setAttribute('color', new Float32BufferAttribute(cols, 3))
  body.computeVertexNormals()
  const top = PUMPKIN.radius * PUMPKIN.squash * 2
  const stem = tinted(placed(new CylinderGeometry(0.035, 0.06, 0.16, 6), [0.01, top + 0.05, 0], [1, 1, 1], [0.15, 0, 0.2]), '#3b3a1c')
  const g = mergeGeometries([body, stem], false)
  body.dispose()
  stem.dispose()
  if (!g) throw new Error('Could not build the pumpkin')
  g.computeBoundingSphere()
  return g
}

/**
 * The carved face (triangle eyes, a nose and a jagged grin), laid onto the front of the pumpkin
 * surface so it reads as a glowing cut. Use an unlit, glowing material.
 */
export function makePumpkinFaceGeometry(): BufferGeometry {
  const shapes: Shape[] = []
  const tri = (pts: Array<[number, number]>) => {
    const s = new Shape()
    s.moveTo(...pts[0]!)
    for (const p of pts.slice(1)) s.lineTo(...p)
    s.closePath()
    shapes.push(s)
  }
  tri([[-0.24, 0.07], [-0.07, 0.07], [-0.15, 0.2]])
  tri([[0.07, 0.07], [0.24, 0.07], [0.15, 0.2]])
  tri([[-0.04, -0.02], [0.04, -0.02], [0, 0.05]])
  // The grin: a crescent with teeth.
  const m = new Shape()
  m.moveTo(-0.27, -0.06)
  m.lineTo(-0.17, -0.11)
  m.lineTo(-0.13, -0.07)
  m.lineTo(-0.06, -0.13)
  m.lineTo(0.0, -0.09)
  m.lineTo(0.06, -0.13)
  m.lineTo(0.13, -0.07)
  m.lineTo(0.17, -0.11)
  m.lineTo(0.27, -0.06)
  m.quadraticCurveTo(0.2, -0.26, 0, -0.26)
  m.quadraticCurveTo(-0.2, -0.26, -0.27, -0.06)
  shapes.push(m)
  const g = new ShapeGeometry(shapes, 4)
  // Project each vertex onto the front of the pumpkin, a hair outside it.
  const pos = g.getAttribute('position')
  const cy = PUMPKIN.radius * PUMPKIN.squash
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i) * 1.15
    const ny = y / (PUMPKIN.radius * PUMPKIN.squash)
    const r = pumpkinRadiusAt(Math.atan2(x, PUMPKIN.radius))
    const z = Math.sqrt(Math.max(0.001, r * r * (1 - ny * ny) - x * x))
    pos.setXYZ(i, x, cy + y, z + 0.006)
  }
  g.computeVertexNormals()
  g.computeBoundingSphere()
  return g
}
