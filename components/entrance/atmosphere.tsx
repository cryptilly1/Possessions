"use client";
// Sky, ground and fog patterns adapted from Witness (Evidence Time Machine), MIT License,
// Copyright (c) 2026 Evidence Time Machine contributors.

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  BackSide,
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Fog,
  Object3D,
  PlaneGeometry,
  RepeatWrapping,
  ShaderMaterial,
  type DirectionalLight,
  type InstancedMesh,
} from "three";
import { heightAt, placeTrees } from "@/lib/entrance/layout";
import { makeDeadTree } from "@/lib/three/geometry/deadTree";
import { mulberry32 } from "@/lib/three/prng";
import { makeCobbleTexture, makeSoftBlobTexture, makeStoneBumpTexture } from "@/lib/three/textures";

export const NIGHT = {
  sky: "#04030a",
  horizon: "#3b2552",
  fog: "#211a33",
  ambient: "#4e4870",
  hemiSky: "#5b4c82",
  hemiGround: "#050308",
  moonlight: "#d5d4ff",
  mist: "#b9b1d8",
} as const;

export const noRaycast = () => undefined;

export function SkyDome() {
  const mat = useMemo(
    () =>
      new ShaderMaterial({
        side: BackSide,
        depthWrite: false,
        fog: false,
        uniforms: { uTop: { value: new Color(NIGHT.sky) }, uHorizon: { value: new Color(NIGHT.horizon) }, uMoon: { value: new Color("#6d5f9e") } },
        vertexShader: `varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: `uniform vec3 uTop; uniform vec3 uHorizon; uniform vec3 uMoon; varying vec3 vP;
          void main(){
            float h = clamp(vP.y, 0.0, 1.0);
            vec3 c = mix(uHorizon, uTop, pow(h, 0.5));
            // A wash of moonlight in the sky around the moon.
            float m = max(dot(vP, normalize(vec3(0.42, 0.34, -0.84))), 0.0);
            c += uMoon * pow(m, 18.0) * 0.55;
            gl_FragColor = vec4(c, 1.0);
          }`,
      }),
    [],
  );
  useEffect(() => () => mat.dispose(), [mat]);
  return (
    <mesh material={mat} raycast={noRaycast} renderOrder={-10}>
      <sphereGeometry args={[160, 32, 16]} />
    </mesh>
  );
}

export function Stars() {
  const geometry = useMemo(() => {
    const rand = mulberry32(99);
    const pts: number[] = [];
    for (let i = 0; i < 700; i++) {
      const theta = rand() * Math.PI * 2;
      const phi = Math.acos(0.12 + rand() * 0.88);
      const r = 140;
      pts.push(r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi), -Math.abs(r * Math.sin(phi) * Math.sin(theta)) - 10);
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(pts, 3));
    return g;
  }, []);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <points geometry={geometry} raycast={noRaycast}>
      <pointsMaterial color="#d9d6f5" size={1.6} sizeAttenuation={false} transparent opacity={0.8} fog={false} />
    </points>
  );
}

/** The full moon behind the House, with a halo and a thin corona. */
export function Moon() {
  const glow = useMemo(() => makeSoftBlobTexture(), []);
  useEffect(() => () => glow.dispose(), [glow]);
  return (
    <group position={[44, 42, -112]}>
      <mesh raycast={noRaycast}>
        <sphereGeometry args={[7, 48, 32]} />
        <meshBasicMaterial color="#f1edda" fog={false} toneMapped={false} />
      </mesh>
      {/* Maria: darker patches on the face. */}
      {[
        [-1.8, 1.6, 2.2],
        [2.1, -0.8, 1.6],
        [0.4, -2.6, 1.3],
      ].map(([x, y, r], i) => (
        <mesh key={i} position={[x, y, 6.6]} raycast={noRaycast}>
          <circleGeometry args={[r, 24]} />
          <meshBasicMaterial color="#cfc8b0" transparent opacity={0.55} fog={false} toneMapped={false} />
        </mesh>
      ))}
      <sprite scale={[70, 70, 1]} raycast={noRaycast}>
        <spriteMaterial map={glow} color="#9b8fd6" transparent opacity={0.55} depthWrite={false} fog={false} blending={AdditiveBlending} />
      </sprite>
      <sprite scale={[26, 26, 1]} raycast={noRaycast}>
        <spriteMaterial map={glow} color="#fff3d6" transparent opacity={0.5} depthWrite={false} fog={false} blending={AdditiveBlending} />
      </sprite>
    </group>
  );
}

export function Ground() {
  const geometry = useMemo(() => {
    const g = new PlaneGeometry(120, 120, 110, 110);
    g.rotateX(-Math.PI / 2);
    const pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) pos.setY(i, heightAt(pos.getX(i), pos.getZ(i) - 10));
    g.translate(0, 0, -10);
    g.computeVertexNormals();
    return g;
  }, []);
  const bump = useMemo(() => {
    const t = makeStoneBumpTexture(5, 256);
    t.wrapS = t.wrapT = RepeatWrapping;
    t.repeat.set(40, 40);
    return t;
  }, []);
  useEffect(
    () => () => {
      geometry.dispose();
      bump.dispose();
    },
    [geometry, bump],
  );
  return (
    <mesh geometry={geometry} raycast={noRaycast}>
      <meshStandardMaterial color="#141019" roughness={1} bumpMap={bump} bumpScale={1.4} />
    </mesh>
  );
}

/** Cobbles from the gate to the porch steps. */
export function CobblePath() {
  const tex = useMemo(() => {
    const t = makeCobbleTexture(5, 256);
    t.wrapS = t.wrapT = RepeatWrapping;
    t.repeat.set(1, 8);
    return t;
  }, []);
  useEffect(() => () => tex.dispose(), [tex]);
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, 0.03, -0.3]} raycast={noRaycast}>
      <planeGeometry args={[2.7, 17.6]} />
      <meshStandardMaterial map={tex} bumpMap={tex} bumpScale={2} color="#6d6676" roughness={0.95} />
    </mesh>
  );
}

export function DeadTrees() {
  const spots = useMemo(() => placeTrees(), []);
  const shapes = useMemo(() => Array.from({ length: 4 }, (_, i) => makeDeadTree(77 + i * 13)), []);
  useEffect(() => () => shapes.forEach((g) => g.dispose()), [shapes]);
  return (
    <group name="DeadTrees">
      {shapes.map((g, i) => (
        <TreeSet key={i} geometry={g} spots={spots.filter((s) => s.shape === i)} />
      ))}
    </group>
  );
}

function TreeSet({ geometry, spots }: { geometry: BufferGeometry; spots: ReturnType<typeof placeTrees> }) {
  const ref = useRef<InstancedMesh>(null);
  useLayoutEffect(() => {
    const m = ref.current;
    if (!m) return;
    const o = new Object3D();
    spots.forEach((s, i) => {
      o.position.set(...s.position);
      o.rotation.set(0, s.rotation, 0);
      o.scale.setScalar(s.scale);
      o.updateMatrix();
      m.setMatrixAt(i, o.matrix);
    });
    m.instanceMatrix.needsUpdate = true;
    m.computeBoundingSphere();
  }, [spots]);
  if (!spots.length) return null;
  return (
    <instancedMesh ref={ref} args={[geometry, undefined, spots.length]} raycast={noRaycast}>
      <meshStandardMaterial color="#0c0a10" roughness={1} />
    </instancedMesh>
  );
}

/** Fog that hugs the ground: stacked sheets of drifting noise, thinner on the path. */
export function GroundFog({ reducedMotion }: { reducedMotion: boolean }) {
  const base = useMemo(
    () =>
      new ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uTime: { value: 0 }, uColor: { value: new Color(NIGHT.mist) }, uLayer: { value: 0 } },
        vertexShader: `varying vec2 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: `uniform float uTime; uniform vec3 uColor; uniform float uLayer; varying vec2 vW;
          float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
          float n(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f);
            return mix(mix(h(i),h(i+vec2(1,0)),u.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),u.x), u.y); }
          float fbm(vec2 p){ float v=0.0, a=0.5; for(int i=0;i<5;i++){ v+=a*n(p); p*=2.03; a*=0.5; } return v; }
          void main(){
            vec2 p = vW * 0.09 + vec2(uTime * 0.018, uTime * 0.007) * (1.0 + uLayer * 0.6);
            float d = fbm(p + uLayer * 7.3);
            float aisle = smoothstep(0.6, 4.5, abs(vW.x));
            float edge = 1.0 - smoothstep(30.0, 50.0, length(vec2(vW.x * 0.8, vW.y + 6.0)));
            // No fog inside the House.
            float indoors = (1.0 - smoothstep(-10.8, -9.6, vW.y)) * (1.0 - smoothstep(5.2, 6.4, abs(vW.x)));
            float a = smoothstep(0.36, 0.86, d) * (0.22 + 0.42 * aisle) * edge * (1.0 - indoors);
            gl_FragColor = vec4(uColor, a * 0.62);
          }`,
      }),
    [],
  );
  const layers = useMemo(
    () =>
      [0, 1, 2, 3].map((i) => {
        const m = base.clone();
        m.uniforms.uLayer = { value: i };
        return m;
      }),
    [base],
  );
  useEffect(
    () => () => {
      base.dispose();
      layers.forEach((m) => m.dispose());
    },
    [base, layers],
  );
  useFrame((st) => {
    if (reducedMotion) return;
    // Shader uniforms are meant to be written every frame; this is three.js state, not React state.
    // eslint-disable-next-line react-hooks/immutability
    for (const m of layers) m.uniforms.uTime.value = st.clock.elapsedTime;
  });
  return (
    <group name="GroundFog">
      {layers.map((m, i) => (
        <mesh key={i} material={m} rotation-x={-Math.PI / 2} position={[0, 0.2 + i * 0.3, -6]} raycast={noRaycast} renderOrder={2}>
          <planeGeometry args={[110, 90]} />
        </mesh>
      ))}
    </group>
  );
}

/**
 * Lightning: a cold flash from above that also washes the fog, then thunder. `strikeAt` fires one at a
 * given moment of the walk; otherwise it strikes every 11 to 19 seconds. Never faster than that.
 */
export function Lightning({ reducedMotion, strikeKey, onStrike }: { reducedMotion: boolean; strikeKey: number; onStrike?: () => void }) {
  const light = useRef<DirectionalLight>(null);
  const scene = useThree((s) => s.scene);
  const baseFog = useMemo(() => new Color(NIGHT.fog), []);
  const flashFog = useMemo(() => new Color("#9c94c9"), []);
  const strike = useRef<number | null>(null);
  const next = useRef(11); // first strike; later ones are spaced 11 to 19 seconds apart
  const lastKey = useRef(strikeKey);

  useFrame(({ clock }) => {
    if (reducedMotion) return;
    const t = clock.elapsedTime;
    if (strikeKey !== lastKey.current) {
      lastKey.current = strikeKey;
      strike.current = t;
      onStrike?.();
    } else if (strike.current === null && t > next.current) {
      strike.current = t;
      onStrike?.();
    }
    let f = 0;
    if (strike.current !== null) {
      const dt = t - strike.current;
      // Two pulses: a flicker, then the main flash, then darkness.
      f = Math.exp(-Math.pow((dt - 0.05) / 0.04, 2)) * 0.6 + Math.exp(-Math.pow((dt - 0.22) / 0.09, 2));
      if (dt > 0.9) {
        strike.current = null;
        next.current = t + 11 + Math.random() * 8;
      }
    }
    if (light.current) light.current.intensity = f * 6;
    const fog = scene.fog as Fog | null;
    if (fog) fog.color.copy(baseFog).lerp(flashFog, f * 0.5);
  });
  return <directionalLight ref={light} position={[-20, 50, -20]} color="#dcdcff" intensity={0} />;
}
