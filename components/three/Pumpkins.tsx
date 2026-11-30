'use client'
// Adapted from Witness (Evidence Time Machine), MIT License, Copyright (c) 2026 Evidence Time Machine contributors.
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { AdditiveBlending, BufferGeometry, Float32BufferAttribute, Object3D, type InstancedMesh, type PointsMaterial } from 'three'
import { makePumpkinFaceGeometry, makePumpkinGeometry, PUMPKIN } from '@/lib/three/geometry/creatures'
import { makeSoftBlobTexture } from '@/lib/three/textures'

export interface PumpkinInstance {
  x: number
  y: number
  z: number
  rotationY: number
  scale: number
  /** Tip back (negative) so the face looks up, e.g. at someone coming down a shaft. */
  tilt?: number
}

const noRaycast = () => undefined

/**
 * Carved jack-o'-lanterns, instanced: one draw call for bodies, one for the glowing faces and one for
 * the glow around them. No lights of their own. The glow flickers slowly; still under reduced motion.
 */
export function Pumpkins({
  pumpkins,
  reducedMotion,
  name = 'Pumpkins',
  faceColor = '#ffb547',
  glowColor = '#ff8a2a',
  flicker = 1,
  glowSize = 1.1,
}: {
  pumpkins: readonly PumpkinInstance[]
  reducedMotion: boolean
  name?: string
  /** Possession: the lanterns' mood. */
  faceColor?: string
  glowColor?: string
  /** 1 is a steady candle; higher gutters and jumps. */
  flicker?: number
  glowSize?: number
}) {
  const faceMat = useRef<import('three').MeshBasicMaterial>(null)
  const body = useMemo(() => makePumpkinGeometry(), [])
  const face = useMemo(() => makePumpkinFaceGeometry(), [])
  const halo = useMemo(() => makeSoftBlobTexture(), [])
  const glow = useMemo(() => {
    const g = new BufferGeometry()
    g.setAttribute(
      'position',
      new Float32BufferAttribute(
        pumpkins.flatMap((p) => [p.x + Math.sin(p.rotationY) * 0.45 * p.scale, p.y + PUMPKIN.radius * PUMPKIN.squash * p.scale, p.z + Math.cos(p.rotationY) * 0.45 * p.scale]),
        3,
      ),
    )
    return g
  }, [pumpkins])
  useEffect(
    () => () => {
      body.dispose()
      face.dispose()
      halo.dispose()
    },
    [body, face, halo],
  )
  useEffect(() => () => glow.dispose(), [glow])
  const bodies = useRef<InstancedMesh>(null)
  const faces = useRef<InstancedMesh>(null)
  const glowMat = useRef<PointsMaterial>(null)
  useLayoutEffect(() => {
    const o = new Object3D()
    pumpkins.forEach((p, i) => {
      o.position.set(p.x, p.y - 0.02, p.z)
      o.rotation.set(p.tilt ?? 0, p.rotationY, 0, 'YXZ')
      o.scale.setScalar(p.scale)
      o.updateMatrix()
      bodies.current?.setMatrixAt(i, o.matrix)
      faces.current?.setMatrixAt(i, o.matrix)
    })
    for (const m of [bodies.current, faces.current]) {
      if (!m) continue
      m.instanceMatrix.needsUpdate = true
      m.computeBoundingSphere()
    }
  }, [pumpkins])
  useFrame(({ clock }) => {
    if (reducedMotion || !glowMat.current) return
    const t = clock.elapsedTime
    const f = flicker
    const k = 0.5 + Math.sin(t * 5.3 * f) * 0.06 * f + Math.sin(t * 13.7 * f) * 0.04 * f - (f > 1.5 && Math.sin(t * 2.1) > 0.92 ? 0.3 : 0)
    glowMat.current.opacity = Math.max(0.1, k)
    if (faceMat.current) faceMat.current.opacity = Math.min(1, 0.65 + k * 0.7)
  })
  if (!pumpkins.length) return null
  return (
    <group name={name}>
      <instancedMesh ref={bodies} args={[body, undefined, pumpkins.length]} raycast={noRaycast}>
        <meshStandardMaterial vertexColors roughness={0.7} emissive="#3a1404" emissiveIntensity={0.6} />
      </instancedMesh>
      <instancedMesh ref={faces} args={[face, undefined, pumpkins.length]} raycast={noRaycast}>
        <meshBasicMaterial ref={faceMat} color={faceColor} toneMapped={false} transparent />
      </instancedMesh>
      <points geometry={glow} raycast={noRaycast}>
        <pointsMaterial ref={glowMat} map={halo} color={glowColor} size={glowSize} transparent opacity={0.5} depthWrite={false} blending={AdditiveBlending} />
      </points>
    </group>
  )
}
