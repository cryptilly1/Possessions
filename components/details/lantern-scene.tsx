"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import type { Group, PointLight } from "three";
import { makeSoftBlobTexture } from "@/lib/three/textures";
import { Pumpkins } from "@/components/three/Pumpkins";
import type { Omen } from "./drawer-omen";

const MOOD: Record<Omen, { face: string; glow: string; light: string; flicker: number; shake: number }> = {
  calm: { face: "#ffb547", glow: "#ff8a2a", light: "#ff9a40", flicker: 1, shake: 0 },
  uneasy: { face: "#ffcc66", glow: "#ffa23a", light: "#ffb048", flicker: 2.2, shake: 0 },
  dire: { face: "#ff3a1c", glow: "#ff1e0e", light: "#ff2a10", flicker: 3.4, shake: 0.012 },
};

function Ledge({ omen, reducedMotion }: { omen: Omen; reducedMotion: boolean }) {
  const mood = MOOD[omen];
  const light = useRef<PointLight>(null);
  const row = useRef<Group>(null);
  const pumpkins = useMemo(
    () => [
      { x: -1.35, y: 0, z: 0.1, rotationY: 0.35, scale: 0.78 },
      { x: 0, y: 0, z: 0.25, rotationY: 0, scale: 1 },
      { x: 1.3, y: 0, z: 0, rotationY: -0.4, scale: 0.7, tilt: 0.06 },
    ],
    [],
  );
  const shadow = useMemo(() => makeSoftBlobTexture(), []);
  useEffect(() => () => shadow.dispose(), [shadow]);
  useFrame(({ clock }) => {
    if (reducedMotion) return;
    const t = clock.elapsedTime;
    if (light.current) light.current.intensity = 6 + Math.sin(t * 7 * mood.flicker) * 1.2 + Math.sin(t * 17 * mood.flicker) * 0.8;
    if (row.current && mood.shake) {
      row.current.position.x = Math.sin(t * 61) * mood.shake;
      row.current.rotation.z = Math.sin(t * 47) * mood.shake * 0.6;
    }
  });
  return (
    <>
      <ambientLight intensity={0.12} />
      <pointLight ref={light} position={[0, 0.8, 1.4]} color={mood.light} intensity={6} distance={6} decay={1.6} />
      {/* No ledge: each lantern sits in its own soft pool of shadow, so the drawer flows straight into them. */}
      {pumpkins.map((p, i) => (
        <mesh key={i} position={[p.x, 0.005, p.z]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[1.3 * p.scale, 0.9 * p.scale]} />
          <meshBasicMaterial map={shadow} color="#000000" transparent opacity={0.8} depthWrite={false} />
        </mesh>
      ))}
      <group ref={row}>
        <Pumpkins pumpkins={pumpkins} reducedMotion={reducedMotion} faceColor={mood.face} glowColor={mood.glow} flicker={mood.flicker} glowSize={1.6} />
      </group>
    </>
  );
}

/** Jack-o'-lanterns at the foot of the drawer. Their faces say how the House feels about this possession. */
export default function LanternScene({ omen, reducedMotion }: { omen: Omen; reducedMotion: boolean }) {
  return (
    <Canvas aria-hidden camera={{ position: [0, 0.75, 3.1], fov: 38 }} dpr={[1, 1.5]} frameloop={reducedMotion ? "demand" : "always"} gl={{ antialias: true, alpha: true }}>
      <Ledge omen={omen} reducedMotion={reducedMotion} />
    </Canvas>
  );
}
