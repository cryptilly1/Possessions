"use client";
// Extruded walls with cut openings and flickering lantern light follow patterns from Witness'
// shed (Evidence Time Machine), MIT License, Copyright (c) 2026 Evidence Time Machine contributors.

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AdditiveBlending,
  BackSide,
  Color,
  DoubleSide,
  ExtrudeGeometry,
  Path,
  RepeatWrapping,
  Shape,
  type Group,
  type MeshBasicMaterial,
  type PointLight,
  type SpriteMaterial,
} from "three";
import { FOYER, HOUSE } from "@/lib/entrance/layout";
import { makeCobwebTexture, makeGrimeTexture, makeSoftBlobTexture, makeStoneBumpTexture } from "@/lib/three/textures";
import { noRaycast } from "./atmosphere";

const W = HOUSE.width / 2;
const WALL = 0.32;
const DW = HOUSE.door.width / 2;
const FRONT_BACK = HOUSE.frontZ - WALL; // z of the inner face of the front wall

interface Win {
  x: number;
  y: number;
  w: number;
  h: number;
  lit: number; // 0 dark, 1 bright
  figure?: boolean;
}
const WINDOWS: Win[] = [
  { x: -3.2, y: 1.2, w: 1.25, h: 2.1, lit: 1 },
  { x: 3.2, y: 1.2, w: 1.25, h: 2.1, lit: 0.55 },
  { x: -3.2, y: 4.1, w: 1.05, h: 1.8, lit: 0.8 },
  { x: 0, y: 4.1, w: 1.05, h: 1.8, lit: 0, figure: true },
  { x: 3.2, y: 4.1, w: 1.05, h: 1.8, lit: 0.15 },
];
const ATTIC = { x: 0, y: 8.1, r: 0.62 };

function archPath(p: Path | Shape, x: number, y: number, w: number, h: number) {
  const hw = w / 2;
  const spring = y + h - hw;
  p.moveTo(x - hw, y);
  p.lineTo(x + hw, y);
  p.lineTo(x + hw, spring);
  p.absarc(x, spring, hw, 0, Math.PI, false);
  p.lineTo(x - hw, y);
}

/** The front: gable wall with the door cut from its foot, arched windows and a round attic window. */
function makeFrontWall(): ExtrudeGeometry {
  const s = new Shape();
  const spring = HOUSE.door.height - DW;
  s.moveTo(-W, 0);
  s.lineTo(-DW, 0);
  s.lineTo(-DW, spring);
  s.absarc(0, spring, DW, Math.PI, 0, true);
  s.lineTo(DW, 0);
  s.lineTo(W, 0);
  s.lineTo(W, HOUSE.wallHeight);
  s.lineTo(0, HOUSE.ridge);
  s.lineTo(-W, HOUSE.wallHeight);
  s.closePath();
  for (const w of WINDOWS) {
    const hole = new Path();
    archPath(hole, w.x, w.y, w.w, w.h);
    s.holes.push(hole);
  }
  const attic = new Path();
  attic.absarc(ATTIC.x, ATTIC.y, ATTIC.r, 0, Math.PI * 2, false);
  s.holes.push(attic);
  const g = new ExtrudeGeometry(s, { depth: WALL, bevelEnabled: false, curveSegments: 18 });
  g.translate(0, 0, -WALL);
  return g;
}

function makeDoorLeaf(): ExtrudeGeometry {
  const s = new Shape();
  const w = HOUSE.door.width - 0.04;
  const spring = HOUSE.door.height - 0.02 - w / 2;
  s.moveTo(0, 0);
  s.lineTo(w, 0);
  s.lineTo(w, spring);
  s.absarc(w / 2, spring, w / 2, 0, Math.PI, false);
  s.lineTo(0, 0);
  const g = new ExtrudeGeometry(s, { depth: 0.09, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 1, curveSegments: 16 });
  return g;
}

function useDisposable<T extends { dispose: () => void }>(make: () => T): T {
  // Made once per mount. `make` is a stable factory by convention.
  const [v] = useState(make);
  useEffect(() => () => v.dispose(), [v]);
  return v;
}

/** Glass behind each opening. Lit panes flicker like candlelight; one pane holds a figure for a moment. */
function Windows({ reducedMotion, figure: figureOn }: { reducedMotion: boolean; figure: boolean }) {
  const mats = useRef<(MeshBasicMaterial | null)[]>([]);
  const figure = useRef<Group>(null);
  const warm = useMemo(() => new Color("#ffad4a"), []);
  const dark = useMemo(() => new Color("#0b0a16"), []);
  const blood = useMemo(() => new Color("#7a0f0f"), []);
  const tmp = useMemo(() => new Color(), []);
  const since = useRef<number | null>(null);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (figureOn && since.current === null) since.current = t;
    const fig = since.current !== null ? t - since.current : -1;
    const showing = fig > 0 && fig < 1.3;
    WINDOWS.forEach((w, i) => {
      const m = mats.current[i];
      if (!m) return;
      let k = w.lit;
      if (!reducedMotion && k > 0) k *= 0.82 + Math.sin(t * (7 + i) + i * 2.1) * 0.08 + Math.sin(t * (19 + i * 3)) * 0.05;
      tmp.copy(dark).lerp(warm, k);
      if (w.figure && showing) tmp.copy(blood).multiplyScalar(0.9 + Math.sin(fig * 30) * 0.1);
      m.color.copy(tmp);
    });
    if (figure.current) figure.current.visible = showing;
  });
  return (
    <group name="Windows">
      {WINDOWS.map((w, i) => (
        <group key={i}>
          <mesh position={[w.x, w.y + w.h / 2, FRONT_BACK - 0.02]} raycast={noRaycast}>
            <planeGeometry args={[w.w + 0.1, w.h + 0.1]} />
            <meshBasicMaterial ref={(m) => void (mats.current[i] = m)} color="#0b0a16" toneMapped={false} />
          </mesh>
          {/* Mullions. */}
          <mesh position={[w.x, w.y + w.h / 2, HOUSE.frontZ - WALL / 2]} raycast={noRaycast}>
            <boxGeometry args={[0.07, w.h, 0.06]} />
            <meshStandardMaterial color="#0d0b10" />
          </mesh>
          <mesh position={[w.x, w.y + w.h * 0.55, HOUSE.frontZ - WALL / 2]} raycast={noRaycast}>
            <boxGeometry args={[w.w, 0.07, 0.06]} />
            <meshStandardMaterial color="#0d0b10" />
          </mesh>
          {/* Sill. */}
          <mesh position={[w.x, w.y - 0.06, HOUSE.frontZ + 0.08]} raycast={noRaycast}>
            <boxGeometry args={[w.w + 0.35, 0.12, 0.26]} />
            <meshStandardMaterial color="#25212b" roughness={1} />
          </mesh>
          {w.figure && (
            <group ref={figure} visible={false} position={[w.x + 0.12, w.y + 0.05, FRONT_BACK - 0.01]}>
              <mesh position={[0, 1.15, 0]} raycast={noRaycast}>
                <circleGeometry args={[0.2, 18]} />
                <meshBasicMaterial color="#020103" />
              </mesh>
              <mesh position={[0, 0.5, 0]} raycast={noRaycast}>
                <planeGeometry args={[0.62, 1.0]} />
                <meshBasicMaterial color="#020103" />
              </mesh>
            </group>
          )}
        </group>
      ))}
      <mesh position={[ATTIC.x, ATTIC.y, FRONT_BACK - 0.02]} raycast={noRaycast}>
        <circleGeometry args={[ATTIC.r + 0.05, 24]} />
        <meshBasicMaterial color="#c8541c" toneMapped={false} />
      </mesh>
      {/* A crooked shutter hanging off its hinge. */}
      <mesh position={[3.2 + 0.95, 4.1 + 0.8, HOUSE.frontZ + 0.07]} rotation={[0, 0.25, -0.32]} raycast={noRaycast}>
        <boxGeometry args={[0.55, 1.7, 0.05]} />
        <meshStandardMaterial color="#1d1712" roughness={1} />
      </mesh>
    </group>
  );
}

/** The front door. `open` is 0 shut to 1 wide open; it swings inward on its left hinge with a slow, heavy ease. */
function Door({ open, reducedMotion }: { open: boolean; reducedMotion: boolean }) {
  const leaf = useDisposable(makeDoorLeaf);
  const hinge = useRef<Group>(null);
  const spill = useRef<SpriteMaterial>(null);
  const light = useRef<PointLight>(null);
  const progress = useRef(0);
  const glow = useDisposable(() => makeSoftBlobTexture());
  useFrame((_, dt) => {
    const want = open ? 1 : 0;
    const k = reducedMotion ? 1 : Math.min(1, dt * 0.9);
    progress.current += (want - progress.current) * k;
    const t = progress.current;
    // A heavy door: it sticks, then gives.
    const ease = t < 0.08 ? t * 0.4 : 0.032 + (t - 0.08) * 1.05;
    if (hinge.current) hinge.current.rotation.y = Math.min(1.78, ease * 1.8);
    if (spill.current) spill.current.opacity = Math.min(0.85, t * 1.2);
    if (light.current) light.current.intensity = t * 5;
  });
  return (
    <group name="FrontDoor">
      <group ref={hinge} position={[-DW + 0.02, 0, HOUSE.frontZ - WALL / 2 - 0.05]}>
        <mesh geometry={leaf} raycast={noRaycast}>
          <meshStandardMaterial color="#2a1810" roughness={0.75} />
        </mesh>
        {/* Panels, knocker, handle. */}
        {[0.75, 1.75].map((y) => (
          <mesh key={y} position={[HOUSE.door.width / 2 - 0.02, y, 0.11]} raycast={noRaycast}>
            <boxGeometry args={[1.0, 0.7, 0.03]} />
            <meshStandardMaterial color="#1f120b" roughness={0.8} />
          </mesh>
        ))}
        <mesh position={[HOUSE.door.width / 2 - 0.02, 2.05, 0.15]} rotation-x={Math.PI / 2} raycast={noRaycast}>
          <torusGeometry args={[0.11, 0.018, 8, 20]} />
          <meshStandardMaterial color="#6b5a36" metalness={0.8} roughness={0.35} />
        </mesh>
        <mesh position={[HOUSE.door.width - 0.2, 1.1, 0.13]} raycast={noRaycast}>
          <sphereGeometry args={[0.045, 12, 8]} />
          <meshStandardMaterial color="#6b5a36" metalness={0.8} roughness={0.35} />
        </mesh>
      </group>
      {/* Warm light that spills out as the door opens. */}
      <sprite position={[0, 1.3, HOUSE.frontZ + 0.4]} scale={[4.2, 4.2, 1]} raycast={noRaycast}>
        <spriteMaterial ref={spill} map={glow} color="#ff9a48" transparent opacity={0} depthWrite={false} blending={AdditiveBlending} />
      </sprite>
      <pointLight ref={light} position={[0, 1.6, HOUSE.frontZ + 1.2]} color="#ffa95c" intensity={0} distance={9} decay={1.6} />
    </group>
  );
}

function PorchLantern({ reducedMotion }: { reducedMotion: boolean }) {
  const light = useRef<PointLight>(null);
  const glow = useDisposable(() => makeSoftBlobTexture());
  useFrame(({ clock }) => {
    if (!reducedMotion && light.current) light.current.intensity = 3.6 + Math.sin(clock.elapsedTime * 6.3) * 0.5 + Math.sin(clock.elapsedTime * 15.7) * 0.3;
  });
  return (
    <group position={[DW + 0.55, 2.3, HOUSE.frontZ + 0.25]}>
      <mesh position={[0, 0.2, -0.13]} raycast={noRaycast}>
        <boxGeometry args={[0.04, 0.04, 0.3]} />
        <meshStandardMaterial color="#1b1a17" metalness={0.6} roughness={0.5} />
      </mesh>
      <mesh raycast={noRaycast}>
        <boxGeometry args={[0.15, 0.24, 0.15]} />
        <meshBasicMaterial color="#ffb860" toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.17, 0]} raycast={noRaycast}>
        <coneGeometry args={[0.13, 0.1, 4]} />
        <meshStandardMaterial color="#1b1a17" metalness={0.6} roughness={0.5} />
      </mesh>
      <sprite scale={[1.6, 1.6, 1]} raycast={noRaycast}>
        <spriteMaterial map={glow} color="#ff9a48" transparent opacity={0.55} depthWrite={false} blending={AdditiveBlending} />
      </sprite>
      <pointLight ref={light} position={[0, -0.05, 0.3]} color="#ffad5c" intensity={3.6} distance={7} decay={1.8} />
    </group>
  );
}

/** Inside the door: a tall hall, a staircase, portraits, and a chandelier that never quite steadies. */
function Foyer({ reducedMotion, lit }: { reducedMotion: boolean; lit: boolean }) {
  const paper = useDisposable(() => {
    const t = makeGrimeTexture(9, 128, 256);
    t.wrapS = t.wrapT = RepeatWrapping;
    t.repeat.set(4, 2);
    return t;
  });
  const glow = useDisposable(() => makeSoftBlobTexture());
  const web = useDisposable(() => makeCobwebTexture(99, "quarter"));
  const light = useRef<PointLight>(null);
  useFrame(({ clock }) => {
    if (reducedMotion || !light.current) return;
    const t = clock.elapsedTime;
    light.current.intensity = 11 + Math.sin(t * 8.3) * 1.6 + Math.sin(t * 21.7) * 1.0;
  });
  const z0 = FRONT_BACK - 0.01;
  const zc = z0 - FOYER.depth / 2;
  return (
    <group name="Foyer" visible={lit}>
      <mesh position={[0, FOYER.height / 2, zc]} raycast={noRaycast}>
        <boxGeometry args={[FOYER.width, FOYER.height, FOYER.depth]} />
        <meshStandardMaterial side={BackSide} color="#2a0f12" roughness={1} bumpMap={paper} bumpScale={1.5} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.01, zc]} raycast={noRaycast}>
        <planeGeometry args={[FOYER.width, FOYER.depth]} />
        <meshStandardMaterial color="#140c08" roughness={0.55} />
      </mesh>
      {/* A runner down the hall. */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.02, zc + 0.5]} raycast={noRaycast}>
        <planeGeometry args={[1.5, FOYER.depth - 1.2]} />
        <meshStandardMaterial color="#2e070a" roughness={1} />
      </mesh>
      {/* The staircase, climbing away into the dark on the right. */}
      {Array.from({ length: 12 }, (_, i) => {
        const back = z0 - FOYER.depth + 0.02;
        const front = back + 3.4 - i * 0.28;
        const h = 0.3 * (i + 1);
        return (
          <mesh key={i} position={[2.75, h / 2, (front + back) / 2]} raycast={noRaycast}>
            <boxGeometry args={[2.3, h, front - back]} />
            <meshStandardMaterial color="#2a1a12" roughness={0.8} />
          </mesh>
        );
      })}
      <mesh position={[1.62, 2.4, z0 - FOYER.depth + 1.75]} rotation-x={-0.83} raycast={noRaycast}>
        <boxGeometry args={[0.07, 0.07, 4.6]} />
        <meshStandardMaterial color="#1a0f0a" roughness={0.6} />
      </mesh>
      {/* Portraits. One of them is watching. */}
      {[
        [-FOYER.width / 2 + 0.06, 2.6, zc + 1.6, Math.PI / 2, false],
        [-FOYER.width / 2 + 0.06, 2.7, zc - 1.6, Math.PI / 2, true],
        [FOYER.width / 2 - 0.06, 2.6, zc + 1.8, -Math.PI / 2, false],
      ].map(([x, y, z, ry, eyes], i) => (
        <group key={i} position={[x as number, y as number, z as number]} rotation-y={ry as number}>
          <mesh raycast={noRaycast}>
            <boxGeometry args={[1.2, 1.6, 0.08]} />
            <meshStandardMaterial color="#5a4320" metalness={0.6} roughness={0.4} />
          </mesh>
          <mesh position={[0, 0, 0.05]} raycast={noRaycast}>
            <planeGeometry args={[0.95, 1.35]} />
            <meshStandardMaterial color="#120c0a" roughness={1} />
          </mesh>
          <mesh position={[0, 0.25, 0.051]} raycast={noRaycast}>
            <circleGeometry args={[0.24, 20]} />
            <meshStandardMaterial color="#3a2a22" roughness={1} />
          </mesh>
          {eyes ? (
            [-0.08, 0.08].map((ex) => (
              <mesh key={ex} position={[ex, 0.28, 0.053]} raycast={noRaycast}>
                <circleGeometry args={[0.022, 10]} />
                <meshBasicMaterial color="#ff3b1f" toneMapped={false} />
              </mesh>
            ))
          ) : null}
        </group>
      ))}
      {/* The chandelier: a ring of candle flames and the light they give. */}
      <group position={[0, FOYER.height - 1.7, zc - 1.0]}>
        <mesh raycast={noRaycast}>
          <torusGeometry args={[0.6, 0.03, 8, 28]} />
          <meshStandardMaterial color="#3a3020" metalness={0.8} roughness={0.4} />
        </mesh>
        {Array.from({ length: 8 }, (_, i) => {
          const a = (i / 8) * Math.PI * 2;
          return (
            <sprite key={i} position={[Math.cos(a) * 0.6, 0.12, Math.sin(a) * 0.6]} scale={[0.35, 0.35, 1]} raycast={noRaycast}>
              <spriteMaterial map={glow} color="#ffc070" transparent opacity={0.9} depthWrite={false} blending={AdditiveBlending} />
            </sprite>
          );
        })}
        <sprite scale={[3.2, 3.2, 1]} raycast={noRaycast}>
          <spriteMaterial map={glow} color="#ff9a48" transparent opacity={0.35} depthWrite={false} blending={AdditiveBlending} />
        </sprite>
        <pointLight ref={light} color="#ff9a48" intensity={11} distance={13} decay={1.5} />
      </group>
      {/* Candle sconces on the side walls. */}
      {[
        [-FOYER.width / 2 + 0.12, 2.3, zc - 0.4],
        [FOYER.width / 2 - 0.12, 2.3, zc + 0.6],
        [-FOYER.width / 2 + 0.12, 2.3, zc - 3.0],
      ].map(([x, y, z], i) => (
        <group key={i} position={[x, y, z]}>
          <mesh raycast={noRaycast}>
            <cylinderGeometry args={[0.035, 0.04, 0.22, 8]} />
            <meshStandardMaterial color="#d8caa4" emissive="#3a2410" emissiveIntensity={0.6} />
          </mesh>
          <sprite position={[0, 0.2, 0]} scale={[0.9, 0.9, 1]} raycast={noRaycast}>
            <spriteMaterial map={glow} color="#ffb060" transparent opacity={0.8} depthWrite={false} blending={AdditiveBlending} />
          </sprite>
        </group>
      ))}
      <pointLight position={[-FOYER.width / 2 + 0.8, 2.6, zc - 1.6]} color="#ff8a3a" intensity={4} distance={7} decay={1.7} />
      {/* Cobwebs in the top corners. */}
      {[
        [-FOYER.width / 2 + 0.02, FOYER.height - 0.02, z0 - 0.02, Math.PI / 2, 1],
        [FOYER.width / 2 - 0.02, FOYER.height - 0.02, z0 - FOYER.depth + 0.02, -Math.PI / 2, 1],
      ].map(([x, y, z, ry, s], i) => (
        <mesh key={i} position={[x, y, z]} rotation-y={ry} scale={[s * 1.4, 1.4, 1]} raycast={noRaycast}>
          <planeGeometry args={[1, 1]} />
          <meshBasicMaterial map={web} color="#efe6d0" transparent opacity={0.6} depthWrite={false} side={DoubleSide} />
        </mesh>
      ))}
    </group>
  );
}

export interface ManorProps {
  reducedMotion: boolean;
  doorOpen: boolean;
  /** Turning this on shows a figure in the upstairs window, once, for a moment. */
  figure: boolean;
  /** The foyer lights only burn once the door is open: every point light costs every surface. */
  foyerLit: boolean;
}

/** The Hollow House: a stone manor with a turret, steep slate roofs, a porch and a door that opens. */
export function Manor({ reducedMotion, doorOpen, figure, foyerLit }: ManorProps) {
  const front = useDisposable(makeFrontWall);
  const bump = useDisposable(() => {
    const t = makeStoneBumpTexture(23, 256);
    t.wrapS = t.wrapT = RepeatWrapping;
    t.repeat.set(3, 3);
    return t;
  });
  const half = W;
  const rise = HOUSE.ridge - HOUSE.wallHeight;
  const slope = Math.atan2(rise, half);
  const roofW = Math.hypot(half + 0.6, rise + 0.6 * Math.tan(slope));
  const zMid = HOUSE.frontZ - HOUSE.depth / 2;
  const stone = <meshStandardMaterial color="#5d5868" roughness={1} bumpMap={bump} bumpScale={2.4} />;
  const slate = <meshStandardMaterial color="#17141c" roughness={0.85} bumpMap={bump} bumpScale={1.2} />;
  const tw = HOUSE.tower;
  const towerZ = HOUSE.frontZ - 1.0;

  return (
    <group name="Manor">
      <mesh geometry={front} position={[0, 0, HOUSE.frontZ]} raycast={noRaycast}>
        {stone}
      </mesh>
      {/* Sides and back. */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * (W - WALL / 2), HOUSE.wallHeight / 2, zMid]} raycast={noRaycast}>
          <boxGeometry args={[WALL, HOUSE.wallHeight, HOUSE.depth]} />
          {stone}
        </mesh>
      ))}
      <mesh position={[0, HOUSE.wallHeight / 2, HOUSE.frontZ - HOUSE.depth]} raycast={noRaycast}>
        <boxGeometry args={[HOUSE.width, HOUSE.wallHeight, WALL]} />
        {stone}
      </mesh>
      {/* Roof. */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[(s * half) / 2, HOUSE.wallHeight + rise / 2 + 0.1, zMid + 0.25]} rotation-z={-s * slope} raycast={noRaycast}>
          <boxGeometry args={[roofW, 0.2, HOUSE.depth + 1.0]} />
          {slate}
        </mesh>
      ))}
      {/* Bargeboards along the gable edge. */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[(s * half) / 2, HOUSE.wallHeight + rise / 2 + 0.02, HOUSE.frontZ + 0.72]} rotation-z={-s * slope} raycast={noRaycast}>
          <boxGeometry args={[roofW, 0.28, 0.1]} />
          <meshStandardMaterial color="#0f0c12" />
        </mesh>
      ))}
      {/* Chimney. */}
      <mesh position={[3.1, HOUSE.ridge - 0.6, zMid - 1.6]} raycast={noRaycast}>
        <boxGeometry args={[0.9, 3.4, 0.9]} />
        {stone}
      </mesh>
      {/* Turret. */}
      <group position={[tw.x, 0, towerZ]}>
        <mesh position={[0, tw.height / 2, 0]} raycast={noRaycast}>
          <cylinderGeometry args={[tw.radius, tw.radius * 1.04, tw.height, 28]} />
          {stone}
        </mesh>
        <mesh position={[0, tw.height + (tw.cap - tw.height) / 2, 0]} raycast={noRaycast}>
          <coneGeometry args={[tw.radius * 1.22, tw.cap - tw.height, 28]} />
          {slate}
        </mesh>
        <mesh position={[0, tw.cap + 0.5, 0]} raycast={noRaycast}>
          <cylinderGeometry args={[0.02, 0.05, 1.1, 6]} />
          <meshStandardMaterial color="#20201f" metalness={0.7} roughness={0.5} />
        </mesh>
        {[3.2, 6.6].map((y, i) => (
          <mesh key={y} position={[0.3, y, tw.radius + 0.01]} raycast={noRaycast}>
            <planeGeometry args={[0.55, 1.05]} />
            <meshBasicMaterial color={i ? "#d36a22" : "#3b1b12"} toneMapped={false} />
          </mesh>
        ))}
      </group>
      {/* Porch: floor, steps, columns and roof. */}
      <mesh position={[0, HOUSE.porch.height / 2, HOUSE.frontZ + HOUSE.porch.depth / 2]} raycast={noRaycast}>
        <boxGeometry args={[5.2, HOUSE.porch.height, HOUSE.porch.depth]} />
        <meshStandardMaterial color="#2d2930" roughness={1} bumpMap={bump} bumpScale={1.5} />
      </mesh>
      {[0, 1].map((i) => (
        <mesh key={i} position={[0, (HOUSE.porch.height * (2 - i)) / 3 / 2, HOUSE.frontZ + HOUSE.porch.depth + 0.2 + i * 0.4]} raycast={noRaycast}>
          <boxGeometry args={[3.2, (HOUSE.porch.height * (2 - i)) / 3, 0.4]} />
          <meshStandardMaterial color="#2d2930" roughness={1} bumpMap={bump} bumpScale={1.5} />
        </mesh>
      ))}
      {[-2.35, -1.2, 1.2, 2.35].map((x) => (
        <mesh key={x} position={[x, HOUSE.porch.height + (HOUSE.porch.roof - HOUSE.porch.height) / 2, HOUSE.frontZ + HOUSE.porch.depth - 0.2]} raycast={noRaycast}>
          <cylinderGeometry args={[0.11, 0.13, HOUSE.porch.roof - HOUSE.porch.height, 12]} />
          <meshStandardMaterial color="#2c2731" roughness={0.9} />
        </mesh>
      ))}
      <mesh position={[0, HOUSE.porch.roof + 0.1, HOUSE.frontZ + HOUSE.porch.depth / 2 + 0.1]} rotation-x={0.12} raycast={noRaycast}>
        <boxGeometry args={[5.6, 0.18, HOUSE.porch.depth + 0.6]} />
        {slate}
      </mesh>
      <Windows reducedMotion={reducedMotion} figure={figure} />
      <Door open={doorOpen} reducedMotion={reducedMotion} />
      <PorchLantern reducedMotion={reducedMotion} />
      <Foyer reducedMotion={reducedMotion} lit={foyerLit} />
    </group>
  );
}
