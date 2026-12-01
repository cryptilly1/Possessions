"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { AdditiveBlending, type Group, type PointLight, type SpriteMaterial } from "three";
import { ProceduralRaven, type RavenMotion } from "@/components/three/ProceduralRaven";
import { heightAt } from "@/lib/entrance/layout";
import { play } from "@/lib/haunt/audio";
import { makeSoftBlobTexture } from "@/lib/three/textures";
import { noRaycast } from "./atmosphere";

const pointer = (on: boolean) => {
  document.body.style.cursor = on ? "pointer" : "";
};

/** Ravens wheeling high over the graves, each on its own slow circle. */
export function CirclingRavens({ reducedMotion }: { reducedMotion: boolean }) {
  const birds = useMemo(
    () => [
      { cx: -2, cz: 1, r: 9, y: 9.5, speed: 0.22, phase: 0 },
      { cx: 3, cz: -3, r: 7, y: 11, speed: -0.27, phase: 2.1 },
      { cx: -5, cz: -6, r: 6, y: 12.5, speed: 0.3, phase: 4.2 },
    ],
    [],
  );
  return (
    <group name="CirclingRavens">
      {birds.map((b, i) => (
        <Circler key={i} {...b} reducedMotion={reducedMotion} />
      ))}
    </group>
  );
}

function Circler({ cx, cz, r, y, speed, phase, reducedMotion }: { cx: number; cz: number; r: number; y: number; speed: number; phase: number; reducedMotion: boolean }) {
  const g = useRef<Group>(null);
  const motion = useRef<RavenMotion>({ flying: true });
  useFrame(({ clock }) => {
    if (!g.current) return;
    const a = phase + (reducedMotion ? 0 : clock.elapsedTime * speed);
    const x = cx + Math.cos(a) * r;
    const z = cz + Math.sin(a) * r;
    // Heading along the circle; the model faces +z.
    const dx = -Math.sin(a) * Math.sign(speed);
    const dz = Math.cos(a) * Math.sign(speed);
    g.current.position.set(x, y + Math.sin(a * 3) * 0.4, z);
    g.current.rotation.set(0, Math.atan2(dx, dz), -0.35 * Math.sign(speed));
  });
  return (
    <group ref={g}>
      <ProceduralRaven motion={motion} reducedMotion={reducedMotion} scale={0.85} />
    </group>
  );
}

const LEG_ANGLES = [0.55, 0.2, -0.2, -0.6];

/**
 * Something large with eight legs, crossing the ground just inside the gate in short bursts. Click it and
 * it bolts for the graves. Its eyes catch the light.
 */
export function Crawler({ reducedMotion, interactive }: { reducedMotion: boolean; interactive: boolean }) {
  const root = useRef<Group>(null);
  const legs = useRef<(Group | null)[]>([]);
  const progress = useRef(0.18);
  const bolting = useRef(false);
  const wait = useRef(0);
  const glow = useMemo(() => makeSoftBlobTexture(), []);
  useEffect(() => () => glow.dispose(), [glow]);
  const eyes = useRef<SpriteMaterial>(null);

  const from = { x: -9, z: 6.4 };
  const to = { x: 9, z: 4.2 };
  const heading = Math.atan2(to.x - from.x, to.z - from.z);

  useFrame(({ clock }, dt) => {
    const g = root.current;
    if (!g) return;
    const t = clock.elapsedTime;
    let moving = false;
    if (reducedMotion) {
      progress.current = 0.32;
    } else if (wait.current > 0) {
      // Off in the graves between crossings.
      wait.current -= dt;
      if (wait.current <= 0) progress.current = 0;
    } else {
      // Stop, go. Scuttle for a moment, then freeze as if it heard you.
      const burst = bolting.current || Math.sin(t * 1.7) + Math.sin(t * 0.63) > 0.2;
      if (burst) {
        progress.current += dt * (bolting.current ? 0.32 : 0.055);
        moving = true;
      }
      if (progress.current >= 1) {
        bolting.current = false;
        wait.current = 7 + Math.random() * 5;
      }
    }
    const p = Math.min(1, progress.current);
    const x = from.x + (to.x - from.x) * p;
    const z = from.z + (to.z - from.z) * p;
    g.position.set(x, heightAt(x, z) + 0.08, z);
    g.rotation.y = heading + Math.sin(t * 2.3) * (moving ? 0.12 : 0.02);
    g.visible = wait.current <= 0 && p > 0.001 && p < 0.999;
    // Legs: alternating tetrapod gait while moving, a slow twitch while still.
    const speed = bolting.current ? 34 : 18;
    legs.current.forEach((leg, i) => {
      if (!leg) return;
      const side = i < 4 ? 1 : -1;
      const n = i % 4;
      const phase = (n + (side > 0 ? 0 : 1)) % 2 ? Math.PI : 0;
      const swing = moving ? Math.sin(t * speed + phase) * 0.32 : Math.sin(t * 1.3 + i) * 0.03;
      leg.rotation.y = side * LEG_ANGLES[n] + swing;
      leg.rotation.z = side * (0.5 + (moving ? Math.max(0, Math.cos(t * speed + phase)) * 0.25 : 0));
    });
    if (eyes.current) eyes.current.opacity = 0.75 + Math.sin(t * 3.1) * 0.15;
  });

  const legMat = <meshStandardMaterial color="#0a0809" roughness={0.6} />;
  return (
    <group ref={root} name="Crawler" scale={1.25}>
      {/* Abdomen, then the head end. */}
      <mesh position={[0, 0.22, -0.32]} scale={[0.34, 0.26, 0.42]} raycast={noRaycast}>
        <sphereGeometry args={[1, 18, 14]} />
        <meshStandardMaterial color="#0d0a0c" roughness={0.45} metalness={0.1} />
      </mesh>
      <mesh position={[0, 0.17, 0.12]} scale={[0.2, 0.15, 0.22]} raycast={noRaycast}>
        <sphereGeometry args={[1, 16, 12]} />
        <meshStandardMaterial color="#0a0809" roughness={0.5} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.06, 0.22, 0.31]} raycast={noRaycast}>
          <sphereGeometry args={[0.025, 8, 6]} />
          <meshBasicMaterial color="#ff3a2a" toneMapped={false} />
        </mesh>
      ))}
      <sprite position={[0, 0.23, 0.33]} scale={[0.35, 0.18, 1]} raycast={noRaycast}>
        <spriteMaterial ref={eyes} map={glow} color="#ff2a1a" transparent opacity={0.8} depthWrite={false} blending={AdditiveBlending} />
      </sprite>
      {Array.from({ length: 8 }, (_, i) => {
        const side = i < 4 ? 1 : -1;
        const n = i % 4;
        return (
          <group
            key={i}
            ref={(el) => {
              legs.current[i] = el;
            }}
            position={[side * 0.12, 0.2, 0.18 - n * 0.09]}
          >
            {/* Upper leg rises to a knee, the lower leg comes down to the ground. */}
            <mesh position={[side * 0.24, 0.12, 0]} rotation-z={side * -0.9} raycast={noRaycast}>
              <cylinderGeometry args={[0.022, 0.03, 0.6, 5]} />
              {legMat}
            </mesh>
            <mesh position={[side * 0.62, -0.02, 0]} rotation-z={side * 0.55} raycast={noRaycast}>
              <cylinderGeometry args={[0.012, 0.022, 0.62, 5]} />
              {legMat}
            </mesh>
          </group>
        );
      })}
      <mesh
        position={[0, 0.25, 0]}
        onPointerOver={(e) => {
          if (!interactive || bolting.current) return;
          e.stopPropagation();
          pointer(true);
        }}
        onPointerOut={() => pointer(false)}
        onClick={(e) => {
          if (!interactive || bolting.current) return;
          e.stopPropagation();
          pointer(false);
          bolting.current = true;
          play("whisper", { volume: 0.35, rate: 1.9, reverb: 0.3 });
        }}
      >
        <sphereGeometry args={[0.95, 8, 6]} />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
      </mesh>
    </group>
  );
}

/** Warm, uneven light from the two lanterns either side of the gate, so their glow reaches the ground. */
export function PumpkinGlow({ spots, reducedMotion }: { spots: { x: number; y: number; z: number }[]; reducedMotion: boolean }) {
  const lights = useRef<(PointLight | null)[]>([]);
  useFrame(({ clock }) => {
    if (reducedMotion) return;
    const t = clock.elapsedTime;
    lights.current.forEach((l, i) => {
      if (!l) return;
      const f = Math.sin(t * 7.3 + i * 2) * 0.18 + Math.sin(t * 17.1 + i) * 0.12 + (Math.sin(t * 1.1 + i * 3) > 0.94 ? -0.5 : 0);
      l.intensity = 2.4 * (1 + f);
    });
  });
  return (
    <>
      {spots.map((s, i) => (
        <pointLight
          key={i}
          ref={(el) => {
            lights.current[i] = el;
          }}
          position={[s.x, s.y + 0.45, s.z + 0.3]}
          color="#ff8a2a"
          intensity={2.4}
          distance={4.5}
          decay={2}
        />
      ))}
    </>
  );
}
