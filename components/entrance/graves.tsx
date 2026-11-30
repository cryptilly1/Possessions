"use client";
// Instanced headstones adapted from Witness (Evidence Time Machine), MIT License,
// Copyright (c) 2026 Evidence Time Machine contributors.

import { useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { AdditiveBlending, Color, Object3D, type InstancedMesh, type SpriteMaterial } from "three";
import { EPITAPHS, epitaphPlots, placePlots, type Plot } from "@/lib/entrance/layout";
import { makeCross } from "@/lib/three/geometry/deadTree";
import { disposeTombstoneShapes, ENGRAVING_Z, getTombstoneShape, type TombstoneVariant } from "@/lib/three/geometry/tombstoneShapes";
import { makeCrackTexture, makeEngravingTexture, makeSoftBlobTexture, makeStoneBumpTexture } from "@/lib/three/textures";
import { noRaycast } from "./atmosphere";

const VARIANTS: TombstoneVariant[] = ["slab", "arch", "tablet", "obelisk"];

function placeObject(o: Object3D, p: Plot) {
  o.position.set(...p.position);
  o.rotation.set(p.lean * 0.4, p.rotationY, p.lean);
  o.scale.setScalar(p.scale);
  o.updateMatrix();
}

/** Weathered stone: grey, some greened with lichen, some nearly black with damp. */
function stoneColor(p: Plot): Color {
  const c = new Color();
  if (p.tint < 0.25) c.setHSL(0.24, 0.16, 0.3 + p.tint * 0.2);
  else if (p.tint > 0.85) c.setHSL(0.7, 0.06, 0.16);
  else c.setHSL(0.68, 0.05, 0.32 + (p.tint - 0.25) * 0.2);
  return c;
}

function StoneSet({ variant, plots }: { variant: TombstoneVariant; plots: Plot[] }) {
  const shape = getTombstoneShape(variant);
  const stone = useRef<InstancedMesh>(null);
  const plinth = useRef<InstancedMesh>(null);
  const bump = useMemo(() => makeStoneBumpTexture(11 + VARIANTS.indexOf(variant), 256), [variant]);
  useEffect(() => () => bump.dispose(), [bump]);
  useLayoutEffect(() => {
    const o = new Object3D();
    plots.forEach((p, i) => {
      placeObject(o, p);
      stone.current?.setMatrixAt(i, o.matrix);
      plinth.current?.setMatrixAt(i, o.matrix);
      stone.current?.setColorAt(i, stoneColor(p));
    });
    for (const m of [stone.current, plinth.current]) {
      if (!m) continue;
      m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
      m.computeBoundingSphere();
    }
  }, [plots]);
  if (!plots.length) return null;
  return (
    <>
      <instancedMesh ref={stone} args={[shape.geometry, undefined, plots.length]} raycast={noRaycast}>
        <meshStandardMaterial roughness={0.95} bumpMap={bump} bumpScale={2.2} />
      </instancedMesh>
      <instancedMesh ref={plinth} args={[shape.plinth, undefined, plots.length]} raycast={noRaycast}>
        <meshStandardMaterial color="#2a2830" roughness={1} bumpMap={bump} bumpScale={1.5} />
      </instancedMesh>
    </>
  );
}

function Crosses({ plots }: { plots: Plot[] }) {
  const geo = useMemo(() => makeCross(), []);
  const ref = useRef<InstancedMesh>(null);
  useEffect(() => () => geo.dispose(), [geo]);
  useLayoutEffect(() => {
    const o = new Object3D();
    plots.forEach((p, i) => {
      o.position.set(...p.position);
      o.rotation.set(p.lean * 0.6, p.rotationY, p.lean * 1.4);
      o.scale.setScalar(p.scale * 1.5);
      o.updateMatrix();
      ref.current?.setMatrixAt(i, o.matrix);
    });
    if (ref.current) {
      ref.current.instanceMatrix.needsUpdate = true;
      ref.current.computeBoundingSphere();
    }
  }, [plots]);
  if (!plots.length) return null;
  return (
    <instancedMesh ref={ref} args={[geo, undefined, plots.length]} raycast={noRaycast}>
      <meshStandardMaterial color="#1f1a17" roughness={1} />
    </instancedMesh>
  );
}

/** A stone near the path with its epitaph carved in, a crack, and a candle burning at its foot. */
function EpitaphStone({ plot, text, index, reducedMotion }: { plot: Plot; text: (typeof EPITAPHS)[number]; index: number; reducedMotion: boolean }) {
  const shape = getTombstoneShape(plot.variant === "obelisk" ? "arch" : plot.variant);
  const carving = useMemo(() => makeEngravingTexture(text), [text]);
  const crack = useMemo(() => makeCrackTexture(400 + index, 256), [index]);
  const bump = useMemo(() => makeStoneBumpTexture(31 + index, 256), [index]);
  const glow = useMemo(() => makeSoftBlobTexture(), []);
  const halo = useRef<SpriteMaterial>(null);
  useEffect(
    () => () => {
      carving.dispose();
      crack.dispose();
      bump.dispose();
      glow.dispose();
    },
    [carving, crack, bump, glow],
  );
  useFrame(({ clock }) => {
    if (reducedMotion || !halo.current) return;
    const t = clock.elapsedTime + index * 1.7;
    halo.current.opacity = 0.55 + Math.sin(t * 9.1) * 0.08 + Math.sin(t * 23.3) * 0.05;
  });
  const color = stoneColor(plot);
  const faceY = shape.faceY;
  return (
    <group position={plot.position} rotation={[plot.lean * 0.3, plot.rotationY, plot.lean * 0.6]} scale={plot.scale * 1.12}>
      <mesh geometry={shape.geometry} raycast={noRaycast}>
        <meshStandardMaterial color={color} roughness={0.95} bumpMap={bump} bumpScale={2.2} />
      </mesh>
      <mesh geometry={shape.plinth} raycast={noRaycast}>
        <meshStandardMaterial color="#2a2830" roughness={1} />
      </mesh>
      <mesh position={[0, faceY, ENGRAVING_Z]} raycast={noRaycast}>
        <planeGeometry args={[1.45, 1.45]} />
        <meshStandardMaterial map={carving} transparent roughness={1} depthWrite={false} />
      </mesh>
      <mesh position={[0.1, faceY + 0.25, ENGRAVING_Z + 0.002]} raycast={noRaycast}>
        <planeGeometry args={[1.3, 1.3]} />
        <meshBasicMaterial map={crack} transparent opacity={0.8} depthWrite={false} />
      </mesh>
      {/* A grave candle in a glass jar. */}
      <group position={[0.55, 0.16, 0.42]}>
        <mesh raycast={noRaycast}>
          <cylinderGeometry args={[0.07, 0.07, 0.18, 12]} />
          <meshStandardMaterial color="#7a1d1d" transparent opacity={0.8} roughness={0.2} emissive="#ff4a1a" emissiveIntensity={0.6} />
        </mesh>
        <sprite position={[0, 0.16, 0]} scale={[0.9, 0.9, 1]} raycast={noRaycast}>
          <spriteMaterial ref={halo} map={glow} color="#ff7a2e" transparent opacity={0.55} depthWrite={false} blending={AdditiveBlending} />
        </sprite>
      </group>
    </group>
  );
}

export function Graves({ reducedMotion }: { reducedMotion: boolean }) {
  const plots = useMemo(() => placePlots(), []);
  const named = useMemo(() => epitaphPlots(plots), [plots]);
  const namedIds = useMemo(() => new Set(named.map((p) => p.id)), [named]);
  const stones = plots.filter((p) => p.kind === "stone" && !namedIds.has(p.id));
  const crosses = plots.filter((p) => p.kind === "cross");
  useEffect(() => () => disposeTombstoneShapes(), []);
  return (
    <group name="Graves">
      {VARIANTS.map((v) => (
        <StoneSet key={v} variant={v} plots={stones.filter((p) => p.variant === v)} />
      ))}
      <Crosses plots={crosses} />
      {named.map((p, i) => (
        <EpitaphStone key={p.id} plot={p} text={EPITAPHS[i]} index={i} reducedMotion={reducedMotion} />
      ))}
    </group>
  );
}
