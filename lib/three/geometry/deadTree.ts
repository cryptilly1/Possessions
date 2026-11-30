// Adapted from Witness (Evidence Time Machine), MIT License, Copyright (c) 2026 Evidence Time Machine contributors.
import { BufferGeometry, CylinderGeometry, Matrix4, Quaternion, Vector3 } from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { mulberry32 } from '../prng'

// A bare, twisted tree: a trunk that splits into crooked branches and fine twigs. Recursive, seeded,
// merged into one geometry so a whole wood is a few instanced draw calls.

const UP = new Vector3(0, 1, 0)

export function makeDeadTree(seed: number): BufferGeometry {
  const r = mulberry32(seed)
  const parts: BufferGeometry[] = []
  const branch = (start: Vector3, dir: Vector3, length: number, radius: number, depth: number) => {
    // A branch is two or three crooked segments.
    let p = start.clone()
    let d = dir.clone().normalize()
    const segs = depth === 0 ? 3 : 2
    for (let s = 0; s < segs; s++) {
      const len = length / segs
      const end = p.clone().add(d.clone().multiplyScalar(len))
      const r0 = radius * (1 - s / (segs + 1))
      const r1 = radius * (1 - (s + 1) / (segs + 1))
      const g = new CylinderGeometry(Math.max(0.012, r1), Math.max(0.015, r0), len, depth < 2 ? 6 : 4, 1)
      const q = new Quaternion().setFromUnitVectors(UP, d)
      g.applyMatrix4(new Matrix4().compose(p.clone().add(end).multiplyScalar(0.5), q, new Vector3(1, 1, 1)))
      parts.push(g)
      p = end
      // Bend: wander a little, and droop with depth.
      d = d.add(new Vector3((r() - 0.5) * 0.7, (r() - 0.5) * 0.25 - depth * 0.05, (r() - 0.5) * 0.7)).normalize()
    }
    if (depth >= 3 || radius < 0.02) return
    const n = depth === 0 ? 3 + Math.floor(r() * 2) : 2 + Math.floor(r() * 2)
    for (let i = 0; i < n; i++) {
      const spread = 0.55 + r() * 0.5
      const a = r() * Math.PI * 2
      const nd = d.clone().add(new Vector3(Math.cos(a) * spread, 0.15 + r() * 0.35, Math.sin(a) * spread)).normalize()
      branch(p, nd, length * (0.55 + r() * 0.2), radius * 0.6, depth + 1)
    }
  }
  branch(new Vector3(0, -0.2, 0), new Vector3((r() - 0.5) * 0.2, 1, (r() - 0.5) * 0.2), 3.2 + r() * 1.4, 0.22 + r() * 0.06, 0)
  const merged = mergeGeometries(parts.map((g) => g.toNonIndexed()), false)!
  parts.forEach((g) => g.dispose())
  merged.computeVertexNormals()
  return merged
}

/** A grave cross: an upright and a crossbar, in one geometry, base at y = 0. */
export function makeCross(): BufferGeometry {
  const a = new CylinderGeometry(0.07, 0.08, 1.5, 4)
  a.rotateY(Math.PI / 4)
  a.translate(0, 0.75, 0)
  const b = new CylinderGeometry(0.06, 0.06, 0.72, 4)
  b.rotateZ(Math.PI / 2)
  b.rotateX(Math.PI / 4)
  b.translate(0, 1.08, 0)
  const merged = mergeGeometries([a.toNonIndexed(), b.toNonIndexed()], false)!
  a.dispose()
  b.dispose()
  merged.computeVertexNormals()
  return merged
}
