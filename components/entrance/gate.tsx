"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { ConeGeometry, CylinderGeometry, Object3D, RepeatWrapping, type Group, type InstancedMesh } from "three";
import { GATE_Z } from "@/lib/entrance/layout";
import { play } from "@/lib/haunt/audio";
import { makeStoneBumpTexture } from "@/lib/three/textures";
import { ProceduralRaven, type RavenMotion } from "@/components/three/ProceduralRaven";
import { noRaycast } from "./atmosphere";

const PILLAR_X = 1.75;
const LEAF = 1.5;
const IRON = "#0d0c10";

/** Spear-topped pickets either side of the gate. Two draw calls for the whole fence. */
function Fence() {
  const xs = useMemo(() => {
    const out: number[] = [];
    for (let x = 2.15; x < 16; x += 0.3) out.push(x, -x);
    return out;
  }, []);
  const bar = useMemo(() => new CylinderGeometry(0.022, 0.022, 1.7, 6), []);
  const tip = useMemo(() => new ConeGeometry(0.05, 0.16, 4), []);
  const bars = useRef<InstancedMesh>(null);
  const tips = useRef<InstancedMesh>(null);
  useEffect(
    () => () => {
      bar.dispose();
      tip.dispose();
    },
    [bar, tip],
  );
  useLayoutEffect(() => {
    const o = new Object3D();
    xs.forEach((x, i) => {
      // A few pickets lean, bent by a century of weather.
      const lean = Math.sin(x * 3.7) > 0.86 ? 0.12 * Math.sign(Math.sin(x)) : 0;
      o.position.set(x, 0.85, GATE_Z);
      o.rotation.set(0, 0, lean);
      o.updateMatrix();
      bars.current?.setMatrixAt(i, o.matrix);
      o.position.set(x - Math.sin(lean) * 0.85, 1.75, GATE_Z);
      o.updateMatrix();
      tips.current?.setMatrixAt(i, o.matrix);
    });
    for (const m of [bars.current, tips.current]) {
      if (!m) continue;
      m.instanceMatrix.needsUpdate = true;
      m.computeBoundingSphere();
    }
  }, [xs]);
  return (
    <group name="Fence">
      <instancedMesh ref={bars} args={[bar, undefined, xs.length]} raycast={noRaycast}>
        <meshStandardMaterial color={IRON} metalness={0.7} roughness={0.55} />
      </instancedMesh>
      <instancedMesh ref={tips} args={[tip, undefined, xs.length]} raycast={noRaycast}>
        <meshStandardMaterial color={IRON} metalness={0.7} roughness={0.55} />
      </instancedMesh>
      {[0.35, 1.45].map((y) =>
        [-1, 1].map((s) => (
          <mesh key={`${y}:${s}`} position={[s * 9.1, y, GATE_Z]} rotation-z={Math.PI / 2} raycast={noRaycast}>
            <cylinderGeometry args={[0.025, 0.025, 13.9, 6]} />
            <meshStandardMaterial color={IRON} metalness={0.7} roughness={0.55} />
          </mesh>
        )),
      )}
    </group>
  );
}

function Leaf({ side }: { side: -1 | 1 }) {
  // Bars rise towards the middle, forming an arch across the two leaves.
  const bars = Array.from({ length: 7 }, (_, i) => {
    const u = (i + 0.5) / 7;
    const x = -side * u * LEAF;
    const h = 2.1 + Math.sin(u * Math.PI * 0.5) * 0.45;
    return { x, h };
  });
  return (
    <group>
      {bars.map((b, i) => (
        <group key={i}>
          <mesh position={[b.x, b.h / 2, 0]} raycast={noRaycast}>
            <cylinderGeometry args={[0.024, 0.024, b.h, 6]} />
            <meshStandardMaterial color={IRON} metalness={0.7} roughness={0.5} />
          </mesh>
          <mesh position={[b.x, b.h + 0.09, 0]} raycast={noRaycast}>
            <coneGeometry args={[0.055, 0.18, 4]} />
            <meshStandardMaterial color={IRON} metalness={0.7} roughness={0.5} />
          </mesh>
        </group>
      ))}
      {[0.3, 1.2, 1.95].map((y) => (
        <mesh key={y} position={[(-side * LEAF) / 2, y, 0]} rotation-z={Math.PI / 2} raycast={noRaycast}>
          <cylinderGeometry args={[0.03, 0.03, LEAF, 6]} />
          <meshStandardMaterial color={IRON} metalness={0.7} roughness={0.5} />
        </mesh>
      ))}
      {/* A scroll in each leaf. */}
      <mesh position={[(-side * LEAF) / 2, 1.58, 0]} raycast={noRaycast}>
        <torusGeometry args={[0.2, 0.018, 6, 20]} />
        <meshStandardMaterial color={IRON} metalness={0.7} roughness={0.5} />
      </mesh>
    </group>
  );
}

type RavenMode = "perched" | "leaving" | "gone" | "returning";

/**
 * The gate: two stone pillars and an iron double gate that swings inward, slowly, when the walk begins.
 * A raven sits on the right pillar. Click it (or open the gate) and it takes off over the graves; while
 * you wait at the gate it comes back to its post a while later.
 */
export function Gate({ open, reducedMotion, scare = open, interactive = false }: { open: boolean; reducedMotion: boolean; scare?: boolean; interactive?: boolean }) {
  const left = useRef<Group>(null);
  const right = useRef<Group>(null);
  const raven = useRef<Group>(null);
  const motion = useRef<RavenMotion>({ flying: false } as RavenMotion);
  const progress = useRef(0);
  const flight = useRef(0);
  // Already gone if the scene opens with the gate open (e.g. straight inside).
  const mode = useRef<RavenMode>(open ? "gone" : "perched");
  const goneFor = useRef(0);
  const bump = useMemo(() => {
    const t = makeStoneBumpTexture(41, 256);
    t.wrapS = t.wrapT = RepeatWrapping;
    return t;
  }, []);
  useEffect(() => () => bump.dispose(), [bump]);
  useEffect(() => () => void (document.body.style.cursor = ""), []);

  const takeOff = () => {
    if (mode.current !== "perched") return;
    mode.current = "leaving";
    document.body.style.cursor = "";
    play("crow", { volume: 0.7, reverb: 0.5, pan: 0.45 });
    play("wings", { volume: 0.55, pan: 0.4 });
  };

  useFrame((_, dt) => {
    const want = open ? 1 : 0;
    const k = reducedMotion ? 1 : Math.min(1, dt * 0.85);
    progress.current += (want - progress.current) * k;
    const a = progress.current * 1.45;
    if (left.current) left.current.rotation.y = a;
    if (right.current) right.current.rotation.y = -a;

    const r = raven.current;
    if (!r) return;
    if (scare && mode.current === "perched") takeOff();
    const m = mode.current;
    if (m === "leaving") {
      flight.current = reducedMotion ? 6 : flight.current + dt;
      if (flight.current >= 6) {
        mode.current = "gone";
        goneFor.current = 0;
      }
    } else if (m === "gone") {
      goneFor.current += dt;
      // Back to its post once things are quiet at the gate again.
      if (!scare && interactive && goneFor.current > 9) mode.current = "returning";
    } else if (m === "returning") {
      flight.current = reducedMotion ? 0 : flight.current - dt * 1.1;
      if (flight.current <= 0) {
        flight.current = 0;
        mode.current = "perched";
      }
    }
    const f = flight.current;
    const airborne = mode.current === "leaving" || mode.current === "returning";
    motion.current.flying = airborne;
    if (mode.current === "perched") {
      r.position.set(PILLAR_X + 0.05, 3.2, GATE_Z);
      r.rotation.y = 0.6;
      r.visible = true;
    } else {
      r.position.set(PILLAR_X + 0.1 + f * 3.4, 2.95 + f * 1.9 + Math.sin(f * 6) * 0.08, GATE_Z - f * 2.4);
      // Facing away as it leaves, towards you as it comes home.
      r.rotation.y = mode.current === "returning" ? 0.85 : -2.3;
      r.visible = mode.current !== "gone";
    }
  });

  const stone = <meshStandardMaterial color="#3d3944" roughness={1} bumpMap={bump} bumpScale={2.5} />;
  return (
    <group name="Gate">
      <Fence />
      {[-1, 1].map((s) => (
        <group key={s} position={[s * PILLAR_X, 0, GATE_Z]}>
          <mesh position={[0, 1.35, 0]} raycast={noRaycast}>
            <boxGeometry args={[0.55, 2.7, 0.55]} />
            {stone}
          </mesh>
          <mesh position={[0, 2.78, 0]} raycast={noRaycast}>
            <boxGeometry args={[0.72, 0.16, 0.72]} />
            {stone}
          </mesh>
          <mesh position={[0, 2.98, 0]} raycast={noRaycast}>
            <sphereGeometry args={[0.22, 16, 12]} />
            {stone}
          </mesh>
        </group>
      ))}
      <group ref={left} position={[-PILLAR_X + 0.28, 0, GATE_Z]}>
        <Leaf side={-1} />
      </group>
      <group ref={right} position={[PILLAR_X - 0.28, 0, GATE_Z]}>
        <Leaf side={1} />
      </group>
      <group ref={raven} position={[PILLAR_X + 0.05, 3.2, GATE_Z]} rotation-y={0.6}>
        <ProceduralRaven motion={motion} reducedMotion={reducedMotion} scale={0.9} />
        {/* A generous, invisible target: the bird itself is small at this distance. */}
        <mesh
          position={[0, 0.2, 0]}
          onPointerOver={(e) => {
            if (!interactive || mode.current !== "perched") return;
            e.stopPropagation();
            document.body.style.cursor = "pointer";
          }}
          onPointerOut={() => void (document.body.style.cursor = "")}
          onClick={(e) => {
            if (!interactive) return;
            e.stopPropagation();
            takeOff();
          }}
        >
          <sphereGeometry args={[0.55, 8, 6]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
        </mesh>
      </group>
    </group>
  );
}
