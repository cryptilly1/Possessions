"use client";

import Link from "next/link";
import * as React from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { cue } from "@/lib/haunt/audio";
import { useHaunt } from "@/lib/haunt/store";
import { GHOST_FRAG, GHOST_VERT } from "./ghost-shader";

// Timeline, in seconds.
const DARK = 0.18; // a breath of black before it comes
const LUNGE = 0.36; // from the dark to your face
const HOLD = 0.85; // it stays, shaking
const OUT = 0.25; // cut to black

const easeInExpo = (x: number) => (x <= 0 ? 0 : Math.pow(2, 10 * x - 10));

function compile(gl: WebGLRenderingContext, type: number, src: string) {
  const sh = gl.createShader(type)!;
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) ?? "shader");
  return sh;
}

/** Runs the apparition on a canvas. Calls onDone when it has cut to black. Returns a cleanup. */
function runGhost(canvas: HTMLCanvasElement, onDone: () => void): () => void {
  const gl = canvas.getContext("webgl", { antialias: false, alpha: false, powerPreference: "high-performance" });
  if (!gl) {
    const t = window.setTimeout(onDone, (DARK + LUNGE + HOLD + OUT) * 1000);
    return () => window.clearTimeout(t);
  }
  let prog: WebGLProgram;
  try {
    prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, GHOST_VERT));
    gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, GHOST_FRAG));
    gl.linkProgram(prog);
  } catch {
    const t = window.setTimeout(onDone, 1200);
    return () => window.clearTimeout(t);
  }
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "a");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const u = (n: string) => gl.getUniformLocation(prog, n);
  const uRes = u("uRes"), uTime = u("uTime"), uDist = u("uDist"), uMouth = u("uMouth"), uShake = u("uShake"), uFade = u("uFade");

  // Half resolution: cheaper, and the softness helps it read as something seen, not drawn.
  const scale = 0.5;
  const resize = () => {
    canvas.width = Math.max(320, Math.floor(window.innerWidth * scale));
    canvas.height = Math.max(200, Math.floor(window.innerHeight * scale));
    gl.viewport(0, 0, canvas.width, canvas.height);
  };
  resize();
  window.addEventListener("resize", resize);

  const start = performance.now();
  // The room goes silent in the dark beat, so the hit lands on nothing.
  cue.hush(DARK - 0.01);
  let raf = 0;
  let done = false;
  let struck = false;
  const frame = (now: number) => {
    const t = (now - start) / 1000;
    let dist = 14, mouth = 0.3, fade = 0, sx = 0, sy = 0;
    if (t < DARK) {
      dist = 14;
    } else if (t < DARK + LUNGE) {
      if (!struck) {
        struck = true;
        cue.jumpscare();
      }
      const e = (t - DARK) / LUNGE;
      dist = 14 - 10.8 * easeInExpo(e);
      mouth = 0.3 + 0.5 * e;
    } else {
      const h = t - DARK - LUNGE;
      dist = 3.2 - 0.45 * Math.min(1, h / HOLD);
      mouth = Math.min(1, 0.8 + h * 0.5);
      const amp = 0.045 * (1 - Math.min(1, h / (HOLD + OUT)) * 0.5);
      sx = (Math.random() - 0.5) * amp;
      sy = (Math.random() - 0.5) * amp;
      if (h > HOLD) fade = Math.min(1, (h - HOLD) / OUT);
      if (h > HOLD + OUT && !done) {
        done = true;
        onDone();
        return;
      }
    }
    gl.uniform2f(uRes, canvas.width, canvas.height);
    gl.uniform1f(uTime, t);
    gl.uniform1f(uDist, dist);
    gl.uniform1f(uMouth, mouth);
    gl.uniform2f(uShake, sx, sy);
    gl.uniform1f(uFade, fade);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);
  return () => {
    cancelAnimationFrame(raf);
    window.removeEventListener("resize", resize);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  };
}

/**
 * Scare, then make it easy: the face comes out of the dark, and the moment it is gone the House says
 * what it found and offers the one tap that deals with it.
 */
export function Jumpscare() {
  const scare = useHaunt((s) => s.scare);
  const endScare = useHaunt((s) => s.endScare);
  const [phase, setPhase] = React.useState<"face" | "card">("face");
  const [shownId, setShownId] = React.useState<number | null>(null);
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const actionRef = React.useRef<HTMLAnchorElement & HTMLButtonElement>(null);

  // A new scare always starts on the face.
  if (scare && scare.id !== shownId) {
    setShownId(scare.id);
    setPhase("face");
  }

  React.useEffect(() => {
    if (!scare || phase !== "face" || !canvasRef.current) return;
    return runGhost(canvasRef.current, () => {
      setPhase("card");
      cue.laugh(0.2);
    });
  }, [scare, phase]);

  React.useEffect(() => {
    if (phase === "card") actionRef.current?.focus();
  }, [phase]);

  React.useEffect(() => {
    if (!scare) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") endScare();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [scare, endScare]);

  if (!scare) return null;

  return (
    <div className="fixed inset-0 z-[90]" data-testid="jumpscare" data-phase={phase} data-reason={scare.reason}>
      {phase === "face" ? (
        <div className="jumpscare-face absolute inset-0 bg-black" aria-hidden onClick={endScare}>
          <canvas ref={canvasRef} className="h-full w-full" />
          <div className="jumpscare-red" />
        </div>
      ) : (
        <div className="jumpscare-after absolute inset-0 grid place-items-center bg-black/85 p-4" role="alertdialog" aria-modal="true" aria-labelledby="scare-title" aria-describedby="scare-body">
          <div className="jumpscare-card w-full max-w-md space-y-4 rounded-lg border border-blood/50 bg-popover p-6 text-center shadow-2xl">
            <p className="text-[0.65rem] font-semibold uppercase tracking-[0.3em] text-blood">Sorry about that</p>
            <h2 id="scare-title" className="font-display text-2xl tracking-wide">
              {scare.title}
            </h2>
            <p id="scare-body" className="text-sm text-muted-foreground">
              {scare.body}
            </p>
            <div className="flex flex-wrap justify-center gap-2 pt-1">
              {scare.action?.href ? (
                <Link ref={actionRef} href={scare.action.href} onClick={endScare} className={buttonVariants()}>
                  {scare.action.label}
                </Link>
              ) : (
                <Button ref={actionRef} onClick={endScare}>
                  {scare.action?.label ?? "Fine"}
                </Button>
              )}
              {scare.action?.href && (
                <Button variant="ghost" onClick={endScare}>
                  Not now
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
