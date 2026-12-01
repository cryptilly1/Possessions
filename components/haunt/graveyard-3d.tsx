"use client";
// Headstone shapes, carving and stone textures adapted from Witness (Evidence Time Machine), MIT License,
// Copyright (c) 2026 Evidence Time Machine contributors.

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { AdditiveBlending, Color, type PointLight, type SpriteMaterial } from "three";
import { GroundFog, NIGHT, noRaycast } from "@/components/entrance/atmosphere";
import { SheetGhost } from "@/components/three/SheetGhost";
import { makeCross } from "@/lib/three/geometry/deadTree";
import { disposeTombstoneShapes, ENGRAVING_Z, getTombstoneShape, type TombstoneVariant } from "@/lib/three/geometry/tombstoneShapes";
import { makeCrackTexture, makeEngravingTexture, makeSoftBlobTexture, makeStoneBumpTexture, type EngravingText } from "@/lib/three/textures";

export interface Epitaph extends EngravingText {
  id: string;
}

interface Slot {
  x: number;
  z: number;
  variant: TombstoneVariant;
  lean: number;
  turn: number;
  scale: number;
  tint: number;
}

// Carved stones sit in the front row; older, unnamed ones crowd the back.
const FRONT: Slot[] = [
  { x: -4.6, z: -1.6, variant: "arch", lean: -0.05, turn: 0.18, scale: 1, tint: 0.5 },
  { x: -1.5, z: -1.1, variant: "tablet", lean: 0.03, turn: 0.06, scale: 1.05, tint: 0.3 },
  { x: 1.6, z: -1.3, variant: "arch", lean: 0.06, turn: -0.08, scale: 0.98, tint: 0.65 },
  { x: 4.7, z: -1.8, variant: "slab", lean: -0.04, turn: -0.2, scale: 1, tint: 0.2 },
];
const BACK: Slot[] = [
  { x: -8.4, z: -4.2, variant: "obelisk", lean: 0.04, turn: 0.3, scale: 1.1, tint: 0.9 },
  { x: -6.6, z: -6.4, variant: "slab", lean: -0.09, turn: 0.1, scale: 0.9, tint: 0.4 },
  { x: -3.1, z: -5.0, variant: "tablet", lean: 0.1, turn: -0.1, scale: 0.85, tint: 0.7 },
  { x: -0.2, z: -7.2, variant: "arch", lean: -0.06, turn: 0.04, scale: 0.95, tint: 0.15 },
  { x: 3.0, z: -5.4, variant: "obelisk", lean: -0.03, turn: -0.3, scale: 1.2, tint: 0.55 },
  { x: 6.4, z: -4.6, variant: "arch", lean: 0.12, turn: -0.25, scale: 0.9, tint: 0.88 },
  { x: 8.6, z: -6.9, variant: "tablet", lean: -0.07, turn: 0.2, scale: 1, tint: 0.35 },
  { x: 10.4, z: -3.4, variant: "slab", lean: 0.05, turn: -0.4, scale: 0.85, tint: 0.6 },
];
const CROSSES: [number, number, number, number][] = [
  [-10.2, -3.2, 0.12, 1.4],
  [-5.0, -9.0, -0.1, 1.2],
  [1.6, -9.6, 0.08, 1.3],
  [5.0, -8.2, -0.16, 1.1],
];

/** Weathered stone: grey, some greened with lichen, some nearly black with damp. */
function stoneColor(tint: number): Color {
  const c = new Color();
  if (tint < 0.25) c.setHSL(0.24, 0.16, 0.3 + tint * 0.2);
  else if (tint > 0.85) c.setHSL(0.7, 0.06, 0.16);
  else c.setHSL(0.68, 0.05, 0.32 + (tint - 0.25) * 0.2);
  return c;
}

function Stone({ slot, epitaph, index, reducedMotion }: { slot: Slot; epitaph?: Epitaph; index: number; reducedMotion: boolean }) {
  const shape = getTombstoneShape(slot.variant);
  const bump = useMemo(() => makeStoneBumpTexture(51 + index, 256), [index]);
  const carving = useMemo(() => (epitaph ? makeEngravingTexture(epitaph) : null), [epitaph]);
  const crack = useMemo(() => makeCrackTexture(700 + index, 256), [index]);
  useEffect(
    () => () => {
      bump.dispose();
      carving?.dispose();
      crack.dispose();
    },
    [bump, carving, crack],
  );
  const color = useMemo(() => stoneColor(slot.tint), [slot.tint]);
  return (
    <group position={[slot.x, 0, slot.z]} rotation={[slot.lean * 0.4, slot.turn, slot.lean]} scale={slot.scale}>
      <mesh geometry={shape.geometry} raycast={noRaycast}>
        <meshStandardMaterial color={color} roughness={0.95} bumpMap={bump} bumpScale={2.4} />
      </mesh>
      <mesh geometry={shape.plinth} raycast={noRaycast}>
        <meshStandardMaterial color="#26232c" roughness={1} bumpMap={bump} bumpScale={1.4} />
      </mesh>
      {carving && (
        <mesh position={[0, shape.faceY, ENGRAVING_Z]} raycast={noRaycast}>
          <planeGeometry args={[1.45, 1.45]} />
          {/* Unlit, so the names stay readable in the dark; fog still fades the far ones. */}
          <meshBasicMaterial map={carving} color="#a9a090" transparent depthWrite={false} />
        </mesh>
      )}
      <mesh position={[0.12, shape.faceY + 0.2, ENGRAVING_Z + 0.002]} raycast={noRaycast}>
        <planeGeometry args={[1.3, 1.3]} />
        <meshBasicMaterial map={crack} transparent opacity={0.7} depthWrite={false} />
      </mesh>
      {epitaph && <Candle index={index} reducedMotion={reducedMotion} />}
    </group>
  );
}

/** A grave candle in a red glass jar, with a flame that gutters and a small warm light on the stone. */
function Candle({ index, reducedMotion }: { index: number; reducedMotion: boolean }) {
  const glow = useMemo(() => makeSoftBlobTexture(), []);
  useEffect(() => () => glow.dispose(), [glow]);
  const halo = useRef<SpriteMaterial>(null);
  const light = useRef<PointLight>(null);
  useFrame(({ clock }) => {
    if (reducedMotion) return;
    const t = clock.elapsedTime + index * 1.7;
    const f = Math.sin(t * 9.1) * 0.08 + Math.sin(t * 23.3) * 0.05 + Math.sin(t * 2.1) * 0.04;
    if (halo.current) halo.current.opacity = 0.5 + f;
    if (light.current) light.current.intensity = 0.7 + f * 3;
  });
  return (
    <group position={[0.58, 0.16, 0.45]}>
      <mesh raycast={noRaycast}>
        <cylinderGeometry args={[0.075, 0.07, 0.2, 14]} />
        <meshStandardMaterial color="#7a1d1d" transparent opacity={0.82} roughness={0.2} emissive="#ff4a1a" emissiveIntensity={0.7} />
      </mesh>
      <sprite position={[0, 0.17, 0]} scale={[0.7, 0.7, 1]} raycast={noRaycast}>
        <spriteMaterial ref={halo} map={glow} color="#ff7a2e" transparent opacity={0.6} depthWrite={false} blending={AdditiveBlending} />
      </sprite>
      <pointLight ref={light} position={[0.25, 0.3, 0.3]} color="#ff8a3d" intensity={0.7} distance={2.2} decay={2} />
    </group>
  );
}

function Crosses() {
  const geo = useMemo(() => makeCross(), []);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <>
      {CROSSES.map(([x, z, lean, s]) => (
        <mesh key={`${x}:${z}`} geometry={geo} position={[x, 0, z]} rotation={[lean * 0.5, 0.2, lean]} scale={s} raycast={noRaycast}>
          <meshStandardMaterial color="#1f1a17" roughness={1} />
        </mesh>
      ))}
    </>
  );
}

/** Uneven, damp ground that falls away into the dark. */
function Ground() {
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, -0.02, -6]} raycast={noRaycast}>
      <planeGeometry args={[80, 40, 1, 1]} />
      <meshStandardMaterial color="#0e0c13" roughness={1} />
    </mesh>
  );
}

/** A dead tree drawn as a flat silhouette against the sky behind the stones. */
function Tree() {
  const branches: [number, number, number, number, number][] = [
    // x, y, length, angle, thickness
    [0, 0, 5.4, 0, 0.22],
    [0, 3.2, 2.6, 0.7, 0.1],
    [0, 2.4, 2.9, -0.8, 0.12],
    [-1.7, 4.1, 1.4, -0.3, 0.06],
    [1.6, 4.6, 1.5, 0.4, 0.06],
    [0, 5.1, 1.6, -0.2, 0.07],
  ];
  return (
    <group position={[-7.6, 0, -9.4]}>
      {branches.map(([x, y, len, a, w], i) => (
        <mesh key={i} position={[x - Math.sin(a) * (len / 2), y + Math.cos(a) * (len / 2), 0]} rotation-z={a} raycast={noRaycast}>
          <cylinderGeometry args={[w * 0.5, w, len, 6]} />
          <meshStandardMaterial color="#07060a" roughness={1} />
        </mesh>
      ))}
    </group>
  );
}

/** Redraws at a modest rate, so the backdrop never competes with the page in front of it. */
function IdleTicker({ fps }: { fps: number }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    const t = window.setInterval(() => invalidate(), 1000 / fps);
    return () => window.clearInterval(t);
  }, [invalidate, fps]);
  return null;
}

function World({ epitaphs, reducedMotion }: { epitaphs: Epitaph[]; reducedMotion: boolean }) {
  useEffect(() => () => disposeTombstoneShapes(), []);
  return (
    <>
      <fog attach="fog" args={["#0c0a13", 11, 28]} />
      <ambientLight intensity={0.32} color={NIGHT.ambient} />
      <hemisphereLight args={[NIGHT.hemiSky, NIGHT.hemiGround, 0.5]} />
      {/* Moonlight from high on the right, behind the stones, so their edges catch. */}
      <directionalLight position={[8, 10, -12]} intensity={1.1} color={NIGHT.moonlight} />
      <directionalLight position={[-6, 6, 8]} intensity={0.45} color="#9e9be0" />
      <Ground />
      <Tree />
      <Crosses />
      {BACK.map((s, i) => (
        <Stone key={`b${i}`} slot={s} index={10 + i} reducedMotion={reducedMotion} />
      ))}
      {FRONT.map((s, i) => (
        <Stone key={`f${i}`} slot={s} epitaph={epitaphs[i]} index={i} reducedMotion={reducedMotion} />
      ))}
      <SheetGhost reducedMotion={reducedMotion} />
      <GroundFog reducedMotion={reducedMotion} />
    </>
  );
}

/** The Graveyard in 3D: your exorcised feeders carved on the front row. Loaded on the client only. */
export default function Graveyard3D({ epitaphs, reducedMotion }: { epitaphs: Epitaph[]; reducedMotion: boolean }) {
  return (
    <Canvas
      aria-hidden
      camera={{ position: [0, 2.3, 9.2], fov: 40, near: 0.1, far: 60 }}
      onCreated={({ camera }) => camera.lookAt(0, 1.1, -3)}
      dpr={[1, 1.5]}
      frameloop="demand"
      gl={{ antialias: true, alpha: true, powerPreference: "low-power" }}
    >
      {!reducedMotion && <IdleTicker fps={24} />}
      <World epitaphs={epitaphs} reducedMotion={reducedMotion} />
    </Canvas>
  );
}
