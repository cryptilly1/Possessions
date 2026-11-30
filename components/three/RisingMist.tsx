'use client'
// Adapted from Witness (Evidence Time Machine), MIT License, Copyright (c) 2026 Evidence Time Machine contributors.
import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import type { Sprite, SpriteMaterial } from 'three'
import { mulberry32 } from '@/lib/three/prng'

/** Mist puffs scattered over an area, seeded so the scene looks the same each visit. */
export function mistSeeds(count: number, seed = 2026, spread = { x: 16, zNear: 6, zFar: -28 }) {
  const rand = mulberry32(seed + 31)
  const out: Array<{ x: number; z: number; phase: number; speed: number; size: number }> = []
  while (out.length < count) {
    const x = (rand() * 2 - 1) * spread.x
    const z = spread.zNear - rand() * (spread.zNear - spread.zFar)
    const phase = rand()
    const speed = 0.035 + rand() * 0.03
    const size = 5 + rand() * 4
    // Never inside the House (Possession's entrance).
    if (Math.abs(x) < 7 && z < -8.5) continue
    out.push({ x, z, phase, speed, size })
  }
  return out
}
import { makeSoftBlobTexture } from '@/lib/three/textures'

/**
 * Mist that rises from the ground, drifts and fades. Soft sprites that cycle upward, seeded so the
 * layout is identical every run. With reduced motion it is drawn once and holds still.
 */
export function RisingMist({ count = 22, reducedMotion }: { count?: number; reducedMotion: boolean }) {
  const seeds = useMemo(() => mistSeeds(count), [count])
  const texture = useMemo(() => makeSoftBlobTexture(), [])
  const refs = useRef<Array<Sprite | null>>([])
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => () => texture.dispose(), [texture])

  const place = (s: Sprite, i: number, t: number) => {
    const seed = seeds[i]!
    const u = (t * seed.speed + seed.phase) % 1
    s.position.set(seed.x + Math.sin(t * 0.05 + seed.phase * 6) * 1.2, 0.15 + u * 2.8, seed.z)
    ;(s.material as SpriteMaterial).opacity = 0.26 * Math.pow(Math.sin(Math.PI * u), 1.5)
  }

  useEffect(() => {
    if (!reducedMotion) return
    refs.current.forEach((s, i) => s && place(s, i, 0))
    invalidate()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reducedMotion, seeds])

  useFrame((state) => {
    if (reducedMotion) return
    const t = state.clock.elapsedTime
    refs.current.forEach((s, i) => s && place(s, i, t))
  })

  return (
    <group name="Mist">
      {seeds.map((seed, i) => (
        <sprite
          raycast={() => undefined}
          key={i}
          ref={(el) => {
            refs.current[i] = el
          }}
          scale={[seed.size, seed.size * 0.55, 1]}
          position={[seed.x, 0.5, seed.z]}
        >
          <spriteMaterial map={texture} color="#9eabcf" transparent opacity={0} depthWrite={false} />
        </sprite>
      ))}
    </group>
  )
}
