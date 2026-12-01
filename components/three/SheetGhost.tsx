"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { AdditiveBlending, Color, DoubleSide, LatheGeometry, ShaderMaterial, Vector2, type Group, type PointLight } from "three";
import { play } from "@/lib/haunt/audio";
import { makeSoftBlobTexture } from "@/lib/three/textures";

const noRaycast = () => undefined;

const GHOST_VERT = /* glsl */ `
  uniform float uTime;
  varying vec3 vNormalV;
  varying vec3 vViewDir;
  varying float vH;
  void main() {
    vec3 p = position;
    float h = clamp(p.y / 1.6, 0.0, 1.0);
    float a = atan(p.z, p.x);
    // The hem ripples and lifts in the draft; the cloth higher up hardly moves.
    float hem = pow(1.0 - h, 2.2);
    p.y += sin(a * 7.0 + uTime * 3.2) * 0.07 * hem + sin(a * 3.0 - uTime * 1.7) * 0.05 * hem;
    p.xz *= 1.0 + sin(a * 5.0 + uTime * 2.3) * 0.06 * hem;
    // Trailing behind as it drifts.
    p.x -= hem * 0.18 * (0.6 + 0.4 * sin(uTime * 0.9));
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vNormalV = normalize(normalMatrix * normal);
    vViewDir = normalize(-mv.xyz);
    vH = h;
    gl_Position = projectionMatrix * mv;
  }
`;
const GHOST_FRAG = /* glsl */ `
  uniform float uFade;
  uniform vec3 uColor;
  varying vec3 vNormalV;
  varying vec3 vViewDir;
  varying float vH;
  void main() {
    float rim = 1.0 - abs(dot(normalize(vNormalV), normalize(vViewDir)));
    float body = 0.16 + pow(rim, 1.6) * 0.75;
    // Thin and torn at the hem, solid at the head.
    float hem = smoothstep(0.0, 0.35, vH);
    gl_FragColor = vec4(uColor * (0.75 + rim * 0.6), body * hem * uFade);
  }
`;

/** A sheet ghost: a lathed shroud with a rippling hem, hollow eyes and an open mouth, drifting between the graves. */
export function SheetGhost({
  reducedMotion,
  z = -0.9,
  span = 9,
  cycle = 26,
  offset = 9,
  scale = 1.35,
  interactive = false,
}: {
  reducedMotion: boolean;
  /** The line it drifts along, weaving either side of it. */
  z?: number;
  /** Half the width of its drift, centred on x = 0. */
  span?: number;
  /** Seconds for one pass, fading in and out at each end. */
  cycle?: number;
  offset?: number;
  scale?: number;
  /** Click it and it shrieks and fades, then comes back on a later pass. */
  interactive?: boolean;
}) {
  const geometry = useMemo(() => {
    const pts: Vector2[] = [];
    // Profile from the crown down to a flared hem.
    for (let i = 0; i <= 10; i++) {
      const a = (i / 10) * (Math.PI / 2);
      pts.push(new Vector2(Math.sin(a) * 0.36, 1.25 + Math.cos(a) * 0.36));
    }
    pts.push(new Vector2(0.37, 1.05), new Vector2(0.39, 0.8), new Vector2(0.44, 0.5), new Vector2(0.52, 0.2), new Vector2(0.6, 0.0));
    return new LatheGeometry(pts, 48);
  }, []);
  const material = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader: GHOST_VERT,
        fragmentShader: GHOST_FRAG,
        transparent: true,
        depthWrite: false,
        side: DoubleSide,
        uniforms: { uTime: { value: 0 }, uFade: { value: 1 }, uColor: { value: new Color("#dff8ec") } },
      }),
    [],
  );
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );
  const glow = useMemo(() => makeSoftBlobTexture(), []);
  useEffect(() => () => glow.dispose(), [glow]);
  const group = useRef<Group>(null);
  const light = useRef<PointLight>(null);
  const face = useRef<Group>(null);
  const banishedAt = useRef<number | null>(null);
  const clockRef = useRef<{ elapsedTime: number } | null>(null);

  // Shader uniforms are three.js state, written every frame, not React state.
  /* eslint-disable react-hooks/immutability */
  useFrame(({ clock }) => {
    clockRef.current = clock;
    const t = reducedMotion ? 6 : clock.elapsedTime;
    material.uniforms.uTime.value = t;
    // A slow pass across the graves, weaving either side of its line, fading in and out at the ends.
    // `offset` puts it partway along already, so it is in view a few seconds after the scene opens.
    const k = ((t + offset) % cycle) / cycle;
    const x = -span + k * span * 2;
    const zz = z + Math.sin(k * Math.PI * 3) * 1.6;
    const y = 0.75 + Math.sin(t * 1.3) * 0.14;
    let fade = Math.min(1, k / 0.12, (1 - k) / 0.12);
    // Banished: gone in half a second, and stays gone until the next pass begins.
    if (banishedAt.current !== null) {
      const since = clock.elapsedTime - banishedAt.current;
      if (since > cycle * (1 - k) + 0.5 || since > cycle) banishedAt.current = null;
      else fade *= Math.max(0, 1 - since / 0.5);
    }
    material.uniforms.uFade.value = reducedMotion ? 0.9 : fade;
    if (group.current) {
      group.current.position.set(reducedMotion ? span * 0.35 : x, y, reducedMotion ? z + 1.1 : zz);
      group.current.rotation.z = Math.sin(t * 0.9) * 0.06 - 0.05;
      group.current.rotation.y = Math.sin(t * 0.4) * 0.25;
    }
    if (light.current) light.current.intensity = 2.2 * (reducedMotion ? 0.9 : fade);
    // The hollow face goes with the body as it fades out.
    if (face.current) face.current.visible = (reducedMotion ? 0.9 : fade) > 0.25;
  });
  /* eslint-enable react-hooks/immutability */

  return (
    <group ref={group} scale={scale}>
      <mesh
        geometry={geometry}
        material={material}
        raycast={interactive ? undefined : noRaycast}
        renderOrder={3}
        onPointerOver={(e) => {
          if (!interactive || banishedAt.current !== null) return;
          e.stopPropagation();
          document.body.style.cursor = "pointer";
        }}
        onPointerOut={() => void (interactive && (document.body.style.cursor = ""))}
        onClick={(e) => {
          if (!interactive || banishedAt.current !== null || !clockRef.current) return;
          e.stopPropagation();
          document.body.style.cursor = "";
          banishedAt.current = clockRef.current.elapsedTime;
          play("wail", { volume: 0.55, reverb: 0.7 });
        }}
      />
      <group ref={face} position={[0, 1.25, 0.3]}>
        <mesh position={[-0.12, 0.06, 0]} scale={[0.07, 0.11, 0.05]} raycast={noRaycast}>
          <sphereGeometry args={[1, 16, 12]} />
          <meshBasicMaterial color="#020203" />
        </mesh>
        <mesh position={[0.12, 0.06, 0]} scale={[0.07, 0.11, 0.05]} raycast={noRaycast}>
          <sphereGeometry args={[1, 16, 12]} />
          <meshBasicMaterial color="#020203" />
        </mesh>
        <mesh position={[0, -0.14, 0.01]} scale={[0.06, 0.1, 0.04]} raycast={noRaycast}>
          <sphereGeometry args={[1, 16, 12]} />
          <meshBasicMaterial color="#020203" />
        </mesh>
      </group>
      <sprite position={[0, 0.9, 0]} scale={[2.6, 2.6, 1]} raycast={noRaycast}>
        <spriteMaterial map={glow} color="#7dffc4" transparent opacity={0.22} depthWrite={false} blending={AdditiveBlending} />
      </sprite>
      <pointLight ref={light} position={[0, 0.9, 0.4]} color="#9dffd2" intensity={2.2} distance={4.5} decay={2} />
    </group>
  );
}

