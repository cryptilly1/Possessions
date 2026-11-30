'use client'
// Adapted from Witness (Evidence Time Machine), MIT License, Copyright (c) 2026 Evidence Time Machine contributors.
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { DoubleSide, Euler, Matrix4, Quaternion, Vector3, type InstancedMesh } from 'three'
import { makeBatBodyGeometry, makeBatEyesGeometry, makeBatWingGeometry } from '@/lib/three/geometry/creatures'
type Vec3 = [number, number, number]
export interface Roost { position: Vec3; rotationY: number; scale: number; phase: number }
export interface Flight { center: Vec3; radius: number; speed: number; phase: number; bob: number; scale: number }

export interface BatsProps {
  /** Bats hanging upside down, feet at the given point. */
  roosts?: readonly Roost[]
  /** Bats flying in circles. */
  flights?: readonly Flight[]
  reducedMotion: boolean
  name?: string
  /** Far-off bats (crossing the moon) must not vanish in the fog. */
  fog?: boolean
}

const noRaycast = () => undefined

/**
 * Bats, instanced: one draw call for bodies and one per wing side. Wing flapping is a per-instance matrix,
 * written in useFrame from the clock; nothing goes through React state. Under reduced motion the bats are
 * posed once and stay still. Bats are never raycast, so they never block a click on evidence.
 */
export function Bats({ roosts = [], flights = [], reducedMotion, name = 'Bats', fog = true }: BatsProps) {
  const body = useMemo(() => makeBatBodyGeometry(), [])
  const wing = useMemo(() => makeBatWingGeometry(), [])
  const eyeGeo = useMemo(() => makeBatEyesGeometry(), [])
  useEffect(
    () => () => {
      body.dispose()
      wing.dispose()
      eyeGeo.dispose()
    },
    [body, wing, eyeGeo],
  )
  const bodies = useRef<InstancedMesh>(null)
  const rights = useRef<InstancedMesh>(null)
  const lefts = useRef<InstancedMesh>(null)
  const eyes = useRef<InstancedMesh>(null)
  const count = roosts.length + flights.length

  const scratch = useMemo(() => ({ m: new Matrix4(), w: new Matrix4(), t: new Matrix4(), rz: new Matrix4(), sc: new Matrix4(), q: new Quaternion(), e: new Euler(), p: new Vector3(), s: new Vector3(), mirror: new Matrix4().makeScale(-1, 1, 1) }), [])

  const pose = (time: number) => {
    const b = bodies.current
    const r = rights.current
    const l = lefts.current
    if (!b || !r || !l) return
    const { m, w, t, rz, sc, q, e, p, s, mirror } = scratch
    const write = (i: number, wingAngle: number, span: number) => {
      b.setMatrixAt(i, m)
      eyes.current?.setMatrixAt(i, m)
      // Right wing: hinge just off the body's right side, flap about the forward axis.
      w.copy(m).multiply(t.makeTranslation(0.026, 0.006, 0)).multiply(rz.makeRotationZ(wingAngle)).multiply(sc.makeScale(span, 1, 1))
      r.setMatrixAt(i, w)
      w.copy(m).multiply(t.makeTranslation(-0.026, 0.006, 0)).multiply(rz.makeRotationZ(-wingAngle)).multiply(mirror).multiply(sc.makeScale(span, 1, 1))
      l.setMatrixAt(i, w)
    }
    roosts.forEach((ro, i) => {
      const sway = reducedMotion ? 0 : Math.sin(time * 0.7 + ro.phase) * 0.09
      // Now and then a roosting bat twitches its wings.
      const twitch = reducedMotion ? 0 : Math.max(0, Math.sin(time * 0.31 + ro.phase * 3) - 0.97) * 30
      e.set(Math.PI / 2, ro.rotationY, sway, 'YXZ')
      q.setFromEuler(e)
      p.set(ro.position[0], ro.position[1] - 0.085 * ro.scale, ro.position[2])
      s.setScalar(ro.scale)
      m.compose(p, q, s)
      write(i, -1.2 + twitch * 0.5, 0.45 + twitch * 0.25)
    })
    flights.forEach((f, k) => {
      const a = f.phase + f.speed * time
      const dir = Math.sign(f.speed) || 1
      p.set(f.center[0] + Math.cos(a) * f.radius, f.center[1] + Math.sin(time * 1.3 + f.phase) * f.bob, f.center[2] + Math.sin(a) * f.radius)
      // Heading: along the circle; bank into the turn.
      const vx = -Math.sin(a) * dir
      const vz = Math.cos(a) * dir
      e.set(0, Math.atan2(vx, vz), dir * 0.35, 'YXZ')
      q.setFromEuler(e)
      s.setScalar(f.scale)
      m.compose(p, q, s)
      const flap = reducedMotion ? 0.25 : Math.sin(time * 13 + f.phase * 5) * 0.85 + 0.15
      write(roosts.length + k, flap, 1)
    })
    b.instanceMatrix.needsUpdate = true
    r.instanceMatrix.needsUpdate = true
    l.instanceMatrix.needsUpdate = true
    if (eyes.current) eyes.current.instanceMatrix.needsUpdate = true
  }

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => pose(0), [roosts, flights, reducedMotion])
  useFrame(({ clock }) => {
    if (!reducedMotion) pose(clock.elapsedTime)
  })

  if (count === 0) return null
  return (
    <group name={name}>
      {/* A faint warm glow keeps the silhouettes readable against dark stone. */}
      <instancedMesh ref={bodies} args={[body, undefined, count]} frustumCulled={false} raycast={noRaycast}>
        <meshStandardMaterial vertexColors roughness={0.9} emissive="#3d2117" emissiveIntensity={0.7} fog={fog} />
      </instancedMesh>
      <instancedMesh ref={rights} args={[wing, undefined, count]} frustumCulled={false} raycast={noRaycast}>
        <meshStandardMaterial vertexColors roughness={0.8} side={DoubleSide} emissive="#3d2117" emissiveIntensity={0.7} fog={fog} />
      </instancedMesh>
      <instancedMesh ref={lefts} args={[wing, undefined, count]} frustumCulled={false} raycast={noRaycast}>
        <meshStandardMaterial vertexColors roughness={0.8} side={DoubleSide} emissive="#3d2117" emissiveIntensity={0.7} fog={fog} />
      </instancedMesh>
      <instancedMesh ref={eyes} args={[eyeGeo, undefined, count]} frustumCulled={false} raycast={noRaycast}>
        <meshBasicMaterial vertexColors toneMapped={false} fog={fog} />
      </instancedMesh>
    </group>
  )
}
