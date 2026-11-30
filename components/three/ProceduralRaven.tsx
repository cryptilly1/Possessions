'use client'
// Adapted from Witness (Evidence Time Machine), MIT License, Copyright (c) 2026 Evidence Time Machine contributors.
import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react'
import type { Group } from 'three'
import { disposeRavenParts, HEAD_POS, makeRavenParts, WING_HINGE, wingAngle } from '@/lib/three/raven/ravenGeometry'

export interface RavenMotion {
  /** True while flying; wings flap. False when perched; wings folded, head turns now and then. */
  flying: boolean
}

/**
 * The procedural raven. Animation state is read from a ref in useFrame, so moving or flapping never
 * re-renders React. Used on its own, and as the fallback if a CC0 model fails to load.
 */
export function ProceduralRaven({ motion, reducedMotion = false, scale = 1 }: { motion: MutableRefObject<RavenMotion>; reducedMotion?: boolean; scale?: number }) {
  const parts = useMemo(() => makeRavenParts(), [])
  useEffect(() => () => disposeRavenParts(parts), [parts])
  const left = useRef<Group>(null)
  const right = useRef<Group>(null)
  const head = useRef<Group>(null)
  const phase = useRef(0)

  useFrame((state, dt) => {
    const flying = motion.current.flying
    phase.current = (phase.current + dt * (flying ? 3.2 : 0)) % 1
    const a = reducedMotion && flying ? 0.4 : wingAngle(flying, phase.current)
    if (left.current) left.current.rotation.z = a
    if (right.current) right.current.rotation.z = -a
    if (head.current && !flying && !reducedMotion) {
      // A raven's sudden head turns: hold, then snap to a new angle.
      const t = state.clock.elapsedTime
      head.current.rotation.y = Math.sin(Math.floor(t / 1.7) * 2.3) * 0.7
      head.current.rotation.x = Math.sin(Math.floor(t / 2.3) * 1.9) * 0.15
    }
  })

  return (
    <group scale={scale} name="Raven">
      <mesh geometry={parts.body}>
        <meshStandardMaterial color="#0b0c10" roughness={0.55} metalness={0.2} />
      </mesh>
      <mesh geometry={parts.tail}>
        <meshStandardMaterial color="#090a0d" roughness={0.6} metalness={0.15} side={2} />
      </mesh>
      <mesh geometry={parts.legs}>
        <meshStandardMaterial color="#1a1a1a" roughness={1} side={2} />
      </mesh>
      <group ref={head} position={[HEAD_POS.x, HEAD_POS.y, HEAD_POS.z]}>
        <mesh geometry={parts.head}>
          <meshStandardMaterial color="#0b0c10" roughness={0.5} metalness={0.2} />
        </mesh>
        <mesh geometry={parts.beak}>
          <meshStandardMaterial color="#16171c" roughness={0.4} metalness={0.3} />
        </mesh>
        {[-1, 1].map((s) => (
          <mesh key={s} geometry={parts.eye} position={[s * 0.04, 0.015, 0.04]}>
            <meshBasicMaterial color="#e0a24a" toneMapped={false} />
          </mesh>
        ))}
      </group>
      <group ref={left} position={[-WING_HINGE.x, WING_HINGE.y, WING_HINGE.z]}>
        <mesh geometry={parts.wing}>
          <meshStandardMaterial color="#0a0b0f" roughness={0.6} metalness={0.15} />
        </mesh>
      </group>
      <group ref={right} position={[WING_HINGE.x, WING_HINGE.y, WING_HINGE.z]} scale={[-1, 1, 1]}>
        <mesh geometry={parts.wing}>
          <meshStandardMaterial color="#0a0b0f" roughness={0.6} metalness={0.15} />
        </mesh>
      </group>
    </group>
  )
}
