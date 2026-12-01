"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import { GATE_POSE, HOUSE, WALK, WALK_CUES, placePumpkins } from "@/lib/entrance/layout";
import { play } from "@/lib/haunt/audio";
import { CameraDirector } from "@/lib/three/camera-director";
import { Bats, type Flight } from "@/components/three/Bats";
import { Pumpkins } from "@/components/three/Pumpkins";
import { RisingMist } from "@/components/three/RisingMist";
import { CobblePath, DeadTrees, Ground, GroundFog, Lightning, Moon, NIGHT, SkyDome, Stars } from "./atmosphere";
import { Gate } from "./gate";
import { Graves } from "./graves";
import { Manor } from "./manor";

export type EntranceStage = "gate" | "walking" | "inside";

const TOWER_Z = HOUSE.frontZ - 1.0;
const FLIGHTS: Flight[] = [
  ...Array.from({ length: 7 }, (_, i) => ({
    center: [HOUSE.tower.x, 12.6 + (i % 3) * 0.5, TOWER_Z] as [number, number, number],
    radius: 2.8 + (i % 3) * 0.7,
    speed: 0.8 + (i % 4) * 0.12,
    phase: i * 0.9,
    bob: 0.4,
    scale: 0.42,
  })),
  ...Array.from({ length: 4 }, (_, i) => ({
    center: [3.1, 11.4, HOUSE.frontZ - 6] as [number, number, number],
    radius: 1.8 + i * 0.4,
    speed: -0.9 - i * 0.1,
    phase: i * 1.6,
    bob: 0.3,
    scale: 0.36,
  })),
];

/** Moves the camera: a slow breath while waiting at the gate, then the walk, then stillness inside. */
function Director({ stage, reducedMotion, onArrive }: { stage: EntranceStage; reducedMotion: boolean; onArrive: () => void }) {
  const camera = useThree((s) => s.camera);
  const director = useRef<CameraDirector | null>(null);
  const arrive = useRef(onArrive);
  useEffect(() => {
    arrive.current = onArrive;
  }, [onArrive]);

  useEffect(() => {
    camera.position.set(...GATE_POSE.position);
    camera.lookAt(...GATE_POSE.target);
    director.current = new CameraDirector(camera, null, { reducedMotion });
    return () => director.current?.dispose();
  }, [camera, reducedMotion]);

  useEffect(() => {
    const d = director.current;
    if (!d) return;
    if (stage === "walking") d.play(WALK, () => arrive.current());
    if (stage === "inside") {
      d.cancel();
      const last = WALK[WALK.length - 1].pose;
      camera.position.set(...last.position);
      camera.lookAt(...last.target);
    }
  }, [stage, camera]);

  // Breathing at the gate: a slight sway so the night feels alive while you decide.
  useFrame(({ clock }) => {
    if (reducedMotion || stage !== "gate") return;
    const t = clock.elapsedTime;
    const [x, y, z] = GATE_POSE.position;
    camera.position.set(x + Math.sin(t * 0.25) * 0.35, y + Math.sin(t * 0.5) * 0.05, z);
    camera.lookAt(...GATE_POSE.target);
  });
  return null;
}

function World({ stage, reducedMotion, onArrive }: { stage: EntranceStage; reducedMotion: boolean; onArrive: () => void }) {
  const walking = stage === "walking";
  const inside = stage === "inside";
  const [gateOpen, setGateOpen] = useState(inside);
  const [doorOpen, setDoorOpen] = useState(inside);
  const [figure, setFigure] = useState(false);
  const [strike, setStrike] = useState(0);
  const pumpkins = useMemo(() => placePumpkins(), []);

  // The walk's timeline. Sounds play only if the visitor has unlocked audio with their click.
  useEffect(() => {
    if (!walking) return;
    const timers: number[] = [];
    const at = (s: number, fn: () => void) => timers.push(window.setTimeout(fn, s * 1000));
    const steps = play("footsteps", { volume: 0.7, duration: 7.9, loop: false });
    at(WALK_CUES.gateOpens, () => {
      setGateOpen(true);
      play("door", { volume: 0.5, rate: 1.35, reverb: 0.4 });
    });
    at(WALK_CUES.ravenTakesOff, () => play("crow", { volume: 0.6, reverb: 0.5, pan: 0.5 }));
    at(WALK_CUES.lightning, () => {
      setStrike((n) => n + 1);
      setFigure(true);
    });
    at(WALK_CUES.doorOpens, () => {
      setDoorOpen(true);
      play("door", { volume: 0.9, rate: 0.85, reverb: 0.6 });
    });
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      steps.stop(0.3);
    };
  }, [walking]);

  return (
    <>
      <color attach="background" args={[NIGHT.sky]} />
      <fog attach="fog" args={[NIGHT.fog, 10, 75]} />
      {/* Inside the House the night stops reaching you: the outdoor light falls away and the candles take over. */}
      <ambientLight intensity={inside ? 0.12 : 0.35} color={NIGHT.ambient} />
      <hemisphereLight args={[NIGHT.hemiSky, NIGHT.hemiGround, inside ? 0.12 : 0.55]} />
      <directionalLight position={[44, 42, -112]} intensity={inside ? 0.1 : 1.15} color={NIGHT.moonlight} />
      {/* Moonlight raking the front of the House from the left, so its face reads in the dark. */}
      <directionalLight position={[-28, 34, 38]} intensity={inside ? 0.05 : 0.75} color="#9e9be0" />
      <Lightning reducedMotion={reducedMotion} strikeKey={strike} onStrike={() => play("thunder", { volume: 0.8, at: 0.5, reverb: 0.3 })} />

      <SkyDome />
      <Stars />
      <Moon />
      <Ground />
      <CobblePath />
      <DeadTrees />
      <Graves reducedMotion={reducedMotion} />
      <Gate open={gateOpen || inside} reducedMotion={reducedMotion} />
      <Manor reducedMotion={reducedMotion} doorOpen={doorOpen || inside} figure={figure} foyerLit={doorOpen || inside} />
      <Pumpkins pumpkins={pumpkins} reducedMotion={reducedMotion} />
      <Bats flights={FLIGHTS} reducedMotion={reducedMotion} />
      <GroundFog reducedMotion={reducedMotion} />
      <RisingMist count={26} reducedMotion={reducedMotion} />
      <Director stage={stage} reducedMotion={reducedMotion} onArrive={onArrive} />
    </>
  );
}

export interface EntranceSceneProps {
  stage: EntranceStage;
  reducedMotion: boolean;
  /** The camera has come through the door. */
  onArrive: () => void;
}

/** Redraws an idle scene at a modest rate, so a backdrop never competes with the page in front of it. */
function IdleTicker({ fps }: { fps: number }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    const t = window.setInterval(() => invalidate(), 1000 / fps);
    return () => window.clearInterval(t);
  }, [invalidate, fps]);
  return null;
}

/** The walk up to the Hollow House, in 3D. Loaded only on the client and only when needed. */
export default function EntranceScene({ stage, reducedMotion, onArrive }: EntranceSceneProps) {
  // Full speed only while the camera moves: the walk, and a moment after arriving inside while it settles.
  // Waiting at the gate or sitting behind the sign-in form, the scene is a backdrop and redraws at 30 fps.
  const [settling, setSettling] = useState(false);
  useEffect(() => {
    if (stage !== "inside") return;
    const on = window.setTimeout(() => setSettling(true), 0);
    const off = window.setTimeout(() => setSettling(false), 2500);
    return () => {
      window.clearTimeout(on);
      window.clearTimeout(off);
    };
  }, [stage]);
  const busy = stage === "walking" || settling;
  return (
    <Canvas
      aria-hidden
      camera={{ position: GATE_POSE.position as [number, number, number], fov: 52, near: 0.1, far: 260 }}
      dpr={[1, 1.6]}
      frameloop={!reducedMotion && busy ? "always" : "demand"}
      gl={{ antialias: true, powerPreference: "high-performance" }}
    >
      {!reducedMotion && !busy && <IdleTicker fps={30} />}
      <World stage={stage} reducedMotion={reducedMotion} onArrive={onArrive} />
    </Canvas>
  );
}
