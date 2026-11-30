// Adapted from Witness (Evidence Time Machine), MIT License, Copyright (c) 2026 Evidence Time Machine contributors.
import { BoxGeometry, ExtrudeGeometry, Shape, type BufferGeometry } from 'three'
export type TombstoneVariant = 'slab' | 'arch' | 'tablet' | 'obelisk'

export interface TombstoneShape {
  geometry: ExtrudeGeometry
  plinth: BoxGeometry
  /** Height of the middle of the engraved area. */
  faceY: number
}

const DEPTH = 0.32
const BEVEL = 0.04

function outline(variant: TombstoneVariant): { shape: Shape; faceY: number; halfWidth: number } {
  const s = new Shape()
  switch (variant) {
    case 'slab': {
      const w = 0.8, h = 2.1, r = 0.3
      s.moveTo(-w, 0).lineTo(w, 0).lineTo(w, h - r).quadraticCurveTo(w, h, w - r, h).lineTo(-w + r, h).quadraticCurveTo(-w, h, -w, h - r).lineTo(-w, 0)
      return { shape: s, faceY: 1.05, halfWidth: w }
    }
    case 'arch': {
      const w = 0.82, shoulder = 1.45
      s.moveTo(-w, 0).lineTo(w, 0).lineTo(w, shoulder).absarc(0, shoulder, w, 0, Math.PI, false).lineTo(-w, 0)
      return { shape: s, faceY: 0.95, halfWidth: w }
    }
    case 'tablet': {
      const w = 0.98, h = 1.55, r = 0.18
      s.moveTo(-w, 0).lineTo(w, 0).lineTo(w, h - r).quadraticCurveTo(w, h, w - r, h).lineTo(-w + r, h).quadraticCurveTo(-w, h, -w, h - r).lineTo(-w, 0)
      return { shape: s, faceY: 0.8, halfWidth: w }
    }
    case 'obelisk': {
      s.moveTo(-0.82, 0).lineTo(0.82, 0).lineTo(0.5, 2.15).lineTo(0, 2.6).lineTo(-0.5, 2.15).lineTo(-0.82, 0)
      return { shape: s, faceY: 1.0, halfWidth: 0.82 }
    }
  }
}

const cache = new Map<TombstoneVariant, TombstoneShape>()

/** Shared geometry per variant. Many stones reuse one geometry. */
export function getTombstoneShape(variant: TombstoneVariant): TombstoneShape {
  const hit = cache.get(variant)
  if (hit) return hit
  const { shape, faceY, halfWidth } = outline(variant)
  const geometry = new ExtrudeGeometry(shape, { depth: DEPTH, bevelEnabled: true, bevelSize: BEVEL, bevelThickness: BEVEL, bevelSegments: 2, curveSegments: 12 })
  // Centre the depth so the front face sits at z = +0.2.
  geometry.translate(0, 0, -(DEPTH / 2 + BEVEL / 2) + 0.0)
  const plinth = new BoxGeometry(halfWidth * 2 + 0.38, 0.16, 0.78)
  plinth.translate(0, 0.08, 0.02)
  const made = { geometry, plinth, faceY }
  cache.set(variant, made)
  return made
}

/** Frees GPU memory held by the shared geometry. Call when the scene unmounts. */
export function disposeTombstoneShapes(): void {
  for (const s of cache.values()) {
    ;(s.geometry as BufferGeometry).dispose()
    s.plinth.dispose()
  }
  cache.clear()
}

export const ENGRAVING_Z = DEPTH / 2 + BEVEL / 2 + 0.005
