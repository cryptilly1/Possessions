// Adapted from Witness (Evidence Time Machine), MIT License, Copyright (c) 2026 Evidence Time Machine contributors.
import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from 'three'
import { mulberry32 } from './prng'
import { wrapLines } from './text'

export interface EngravingText {
  kicker: string
  title: string
  status: string
  meta: string
}

/** Text carved on a stone face. Drawn to a canvas at runtime, so no image assets are needed. */
export function makeEngravingTexture(t: EngravingText & { worn?: boolean }): CanvasTexture {
  const c = document.createElement('canvas')
  c.width = 512
  c.height = 512
  const g = c.getContext('2d')
  if (g) {
    // An unmarked stone: the carving is worn almost away. Its title stays faintly readable on purpose,
    // and the panel and list always give it in full.
    if (t.worn) g.globalAlpha = 0.42
    g.textAlign = 'center'
    g.fillStyle = '#e8dfc6'
    g.shadowColor = 'rgba(0,0,0,0.9)'
    g.shadowBlur = 3
    g.shadowOffsetY = 2

    g.font = '600 25px Georgia, serif'
    g.fillText(t.kicker.toUpperCase(), 256, 78)

    g.font = '700 46px Georgia, serif'
    const lines = wrapLines(t.title, 16, 3)
    lines.forEach((l, i) => g.fillText(l, 256, 158 + i * 54))

    const y = 158 + lines.length * 54 + 6
    g.shadowBlur = 0
    g.fillRect(176, y, 160, 3)
    g.shadowBlur = 3

    g.font = '600 23px system-ui, sans-serif'
    wrapLines(t.status.toUpperCase(), 28, 2).forEach((l, i) => g.fillText(l, 256, y + 44 + i * 28))

    g.fillStyle = '#bdb59f'
    g.font = '500 21px system-ui, sans-serif'
    wrapLines(t.meta, 36, 2).forEach((l, i) => g.fillText(l, 256, 452 + i * 26))
  }
  const tex = new CanvasTexture(c)
  tex.colorSpace = SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

/**
 * A jagged crack across a stone face, as a transparent overlay: a dark fissure with a pale chipped
 * edge and branches. Seeded, so each stone keeps its own crack.
 */
export function makeCrackTexture(seed: number, size = 256): CanvasTexture {
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  const g = c.getContext('2d')
  if (g) {
    const rand = mulberry32(seed)
    const path = (x0: number, y0: number, steps: number, dx: number, width: number) => {
      const pts: Array<[number, number]> = [[x0, y0]]
      let x = x0
      let y = y0
      for (let i = 0; i < steps; i++) {
        x += dx * (0.6 + rand() * 0.8)
        y += (size / steps) * (0.7 + rand() * 0.6)
        pts.push([x + (rand() - 0.5) * 18, y])
      }
      for (const [stroke, w, off] of [['rgba(150,156,170,0.22)', width + 1.2, 1.2], ['rgba(3,3,5,0.97)', width, 0]] as const) {
        g.strokeStyle = stroke
        g.lineWidth = w
        g.lineJoin = 'miter'
        g.beginPath()
        pts.forEach(([px, py], i) => (i ? g.lineTo(px + off, py + off) : g.moveTo(px + off, py + off)))
        g.stroke()
      }
      return pts
    }
    const main = path(size * (0.3 + rand() * 0.4), 0, 9, (rand() - 0.5) * 14, 3.2)
    for (let b = 0; b < 3; b++) {
      const [bx, by] = main[2 + Math.floor(rand() * 5)]!
      path(bx, by, 3, (rand() < 0.5 ? -1 : 1) * 16, 1.6)
    }
  }
  const tex = new CanvasTexture(c)
  tex.colorSpace = SRGBColorSpace
  return tex
}

/** One ivy leaf (three-lobed, with a pale vein) on a transparent background. */
export function makeIvyLeafTexture(size = 64): CanvasTexture {
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  const g = c.getContext('2d')
  if (g) {
    const s = size / 64
    g.fillStyle = '#ffffff'
    g.beginPath()
    g.moveTo(32 * s, 60 * s)
    g.bezierCurveTo(10 * s, 50 * s, 2 * s, 34 * s, 12 * s, 26 * s)
    g.bezierCurveTo(14 * s, 14 * s, 26 * s, 6 * s, 32 * s, 4 * s)
    g.bezierCurveTo(38 * s, 6 * s, 50 * s, 14 * s, 52 * s, 26 * s)
    g.bezierCurveTo(62 * s, 34 * s, 54 * s, 50 * s, 32 * s, 60 * s)
    g.fill()
    g.strokeStyle = 'rgba(0,0,0,0.35)'
    g.lineWidth = 1.5 * s
    g.beginPath()
    g.moveTo(32 * s, 58 * s)
    g.lineTo(32 * s, 10 * s)
    g.moveTo(32 * s, 36 * s)
    g.lineTo(16 * s, 28 * s)
    g.moveTo(32 * s, 36 * s)
    g.lineTo(48 * s, 28 * s)
    g.stroke()
  }
  const tex = new CanvasTexture(c)
  tex.colorSpace = SRGBColorSpace
  return tex
}

/** Worn cobbles for the path: irregular stones with dark joints. Seeded. */
export function makeCobbleTexture(seed = 5, size = 256): CanvasTexture {
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  const g = c.getContext('2d')
  if (g) {
    const r = mulberry32(seed)
    g.fillStyle = '#1b2224'
    g.fillRect(0, 0, size, size)
    const rows = 7
    const h = size / rows
    for (let row = 0; row < rows; row++) {
      let x = row % 2 ? -h * 0.5 : 0
      while (x < size) {
        const w = h * (0.8 + r() * 0.6)
        const v = 70 + Math.floor(r() * 55)
        g.fillStyle = `rgb(${v},${v + 6},${v + 8})`
        g.beginPath()
        g.roundRect(x + 3, row * h + 3, w - 6, h - 6, 10)
        g.fill()
        x += w
      }
    }
  }
  const tex = new CanvasTexture(c)
  tex.colorSpace = SRGBColorSpace
  return tex
}

/** Grey speckle used as a bump map so stone does not look like plastic. Seeded, so identical every run. */
export function makeStoneBumpTexture(seed = 11, size = 128): CanvasTexture {
  const c = document.createElement('canvas')
  c.width = size
  c.height = size
  const g = c.getContext('2d')
  if (g) {
    const rand = mulberry32(seed)
    const img = g.createImageData(size, size)
    for (let i = 0; i < size * size; i++) {
      const v = 110 + Math.floor(rand() * 90)
      img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v
      img.data[i * 4 + 3] = 255
    }
    g.putImageData(img, 0, 0)
  }
  const tex = new CanvasTexture(c)
  tex.wrapS = tex.wrapT = RepeatWrapping
  tex.repeat.set(2, 2)
  return tex
}

/** Soft round blob for mist and moon glow. */
export function makeSoftBlobTexture(size = 128): CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')
  if (g) {
    const grad = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
    grad.addColorStop(0, 'rgba(255,255,255,1)')
    grad.addColorStop(0.45, 'rgba(255,255,255,0.45)')
    grad.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = grad
    g.fillRect(0, 0, size, size)
  }
  const tex = new CanvasTexture(c)
  tex.colorSpace = SRGBColorSpace
  return tex
}

/**
 * A cobweb: radial spokes from a hub and sagging spiral threads, with a few broken strands.
 * `quarter` puts the hub in the top-left corner; `fan` puts it at the middle of the top edge.
 * White on transparent; tint with the material colour.
 */
export function makeCobwebTexture(seed: number, kind: 'quarter' | 'fan', size = 256): CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')
  if (g) {
    const r = mulberry32(seed)
    const hub: [number, number] = kind === 'quarter' ? [1, 1] : [size / 2, 1]
    const a0 = kind === 'quarter' ? 0.02 : 0.05
    const a1 = kind === 'quarter' ? Math.PI / 2 - 0.02 : Math.PI - 0.05
    const spokes = kind === 'quarter' ? 7 + Math.floor(r() * 3) : 10 + Math.floor(r() * 4)
    const angles = Array.from({ length: spokes }, (_, i) => a0 + ((a1 - a0) * (i + (r() - 0.5) * 0.4)) / (spokes - 1))
    const reach = kind === 'quarter' ? size * 1.35 : size * 0.98
    const lengths = angles.map(() => reach * (0.75 + r() * 0.25))
    const at = (i: number, d: number): [number, number] => [hub[0] + Math.cos(angles[i]!) * d, hub[1] + Math.sin(angles[i]!) * d]
    g.lineCap = 'round'
    g.strokeStyle = 'rgba(255,255,255,0.85)'
    g.lineWidth = 3
    angles.forEach((_, i) => {
      g.beginPath()
      g.moveTo(...hub)
      g.lineTo(...at(i, lengths[i]!))
      g.stroke()
    })
    // Spiral threads sag towards the hub between spokes.
    g.lineWidth = 2.2
    for (let d = 14; d < reach; d += 9 + r() * 9) {
      g.strokeStyle = `rgba(255,255,255,${0.45 + r() * 0.4})`
      g.beginPath()
      for (let i = 0; i < spokes - 1; i++) {
        if (d > lengths[i]! || d > lengths[i + 1]! || r() < 0.06) continue
        const p = at(i, d)
        const q = at(i + 1, d * (0.96 + r() * 0.08))
        const mid = at(i, d * 0.9)
        const mid2 = at(i + 1, d * 0.9)
        g.moveTo(...p)
        g.quadraticCurveTo((mid[0] + mid2[0]) / 2, (mid[1] + mid2[1]) / 2, ...q)
      }
      g.stroke()
    }
    // Broken strands hanging loose.
    g.lineWidth = 1.8
    for (let k = 0; k < 4; k++) {
      const i = Math.floor(r() * spokes)
      const p = at(i, lengths[i]! * (0.4 + r() * 0.5))
      g.strokeStyle = 'rgba(255,255,255,0.5)'
      g.beginPath()
      g.moveTo(...p)
      g.quadraticCurveTo(p[0] + (r() - 0.5) * 20, p[1] + 20, p[0] + (r() - 0.5) * 30, p[1] + 30 + r() * 40)
      g.stroke()
    }
  }
  const tex = new CanvasTexture(c)
  tex.colorSpace = SRGBColorSpace
  return tex
}

/** Dark damp streaks running down a wall: opaque at the top, fading out at the bottom and sides. */
export function makeGrimeTexture(seed: number, width = 128, height = 256): CanvasTexture {
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  const g = c.getContext('2d')
  if (g) {
    const r = mulberry32(seed)
    for (let k = 0; k < 14; k++) {
      const x = width * (0.15 + r() * 0.7)
      const w = 3 + r() * 14
      const len = height * (0.35 + r() * 0.65)
      const grad = g.createLinearGradient(0, 0, 0, len)
      const a = 0.25 + r() * 0.35
      grad.addColorStop(0, `rgba(18,14,9,${a})`)
      grad.addColorStop(0.7, `rgba(22,18,10,${a * 0.5})`)
      grad.addColorStop(1, 'rgba(22,18,10,0)')
      g.fillStyle = grad
      g.beginPath()
      g.moveTo(x - w / 2, 0)
      g.lineTo(x + w / 2, 0)
      g.quadraticCurveTo(x + w * 0.3, len * 0.6, x + (r() - 0.5) * 4, len)
      g.quadraticCurveTo(x - w * 0.3, len * 0.6, x - w / 2, 0)
      g.fill()
    }
    // A greenish bloom of damp at the top.
    const bloom = g.createRadialGradient(width / 2, 0, 0, width / 2, 0, width * 0.6)
    bloom.addColorStop(0, 'rgba(34,42,24,0.45)')
    bloom.addColorStop(1, 'rgba(34,42,24,0)')
    g.fillStyle = bloom
    g.fillRect(0, 0, width, height)
  }
  const tex = new CanvasTexture(c)
  tex.colorSpace = SRGBColorSpace
  return tex
}
