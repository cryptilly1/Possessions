"use client";

import * as React from "react";
import { GHOST_FRAG, GHOST_VERT } from "./ghost-shader";

/**
 * The raymarched face, held at a distance and drawn continuously while mounted. Black is empty space,
 * so place it with mix-blend-mode: screen. `scream` opens the mouth wide and makes it shake.
 */
export function Apparition({ scream = false, className, width = 220, height = 260 }: { scream?: boolean; className?: string; width?: number; height?: number }) {
  const ref = React.useRef<HTMLCanvasElement>(null);
  const visible = true;
  React.useEffect(() => {
    const canvas = ref.current;
    if (!visible || !canvas) return;
    const gl = canvas.getContext("webgl", { alpha: false, antialias: false });
    if (!gl) return;
    const sh = (type: number, src: string) => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, GHOST_VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, GHOST_FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "a");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const u = (n: string) => gl.getUniformLocation(prog, n);
    const [uRes, uTime, uDist, uMouth, uShake, uFade] = ["uRes", "uTime", "uDist", "uMouth", "uShake", "uFade"].map(u);
    canvas.width = width;
    canvas.height = height;
    gl.viewport(0, 0, canvas.width, canvas.height);
    const start = performance.now();
    let raf = 0;
    const frame = (now: number) => {
      const t = (now - start) / 1000;
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, t);
      gl.uniform1f(uDist, scream ? 3.0 : 3.6 + Math.sin(t * 0.4) * 0.15);
      gl.uniform1f(uMouth, scream ? Math.min(1, 0.5 + t * 0.6) : 0.2 + Math.max(0, Math.sin(t * 0.7)) * 0.25);
      gl.uniform2f(uShake, scream ? (Math.random() - 0.5) * 0.08 : Math.sin(t * 0.3) * 0.04, scream ? (Math.random() - 0.5) * 0.06 : 0);
      gl.uniform1f(uFade, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    // Only stop drawing. Forcing context loss here breaks the second run of this effect (React Strict Mode
    // runs effects twice in development), and the browser frees the context with the canvas anyway.
    return () => cancelAnimationFrame(raf);
  }, [visible, scream, width, height]);

  return <canvas ref={ref} className={className} aria-hidden />;
}
