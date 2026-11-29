"use client";

import * as React from "react";
import { useHaunt, type Bat } from "@/lib/haunt/store";

/** One bat silhouette with glowing eyes. The wings flap on their own pivot. */
export function BatShape({ className, style }: { className?: string; style?: React.CSSProperties }) {
  const wing = "M30 15 C27 8 20 4 2 8 C8 10 10 14 11 20 C14 16 18 16 21 21 C24 18 27 19 30 24 Z";
  return (
    <svg viewBox="0 0 64 32" className={className} style={style} aria-hidden focusable="false">
      <g className="bat-wing-l" style={{ transformOrigin: "30px 16px" }}>
        <path d={wing} fill="currentColor" />
      </g>
      <g className="bat-wing-r" style={{ transformOrigin: "34px 16px" }}>
        <path d={wing} fill="currentColor" transform="translate(64 0) scale(-1 1)" />
      </g>
      <ellipse cx="32" cy="16" rx="3.4" ry="7" fill="currentColor" />
      <path d="M29.5 10 L30.5 5 L32 9 L33.5 5 L34.5 10 Z" fill="currentColor" />
      <circle cx="30.7" cy="13.2" r="0.9" fill="var(--blood)" className="bat-eye" />
      <circle cx="33.3" cy="13.2" r="0.9" fill="var(--blood)" className="bat-eye" />
    </svg>
  );
}

function FlyingBat({ bat }: { bat: Bat }) {
  const style = {
    "--x": `${bat.x}%`,
    "--y": `${bat.y}%`,
    "--dx": `${bat.dx}vw`,
    "--dy": `${bat.dy}vh`,
    "--s": bat.scale,
    "--rot": `${bat.rot}deg`,
    "--delay": `${bat.delay}s`,
    "--dur": `${bat.dur}s`,
  } as React.CSSProperties;

  if (bat.kind === "cross") {
    return (
      <div
        data-testid="bat"
        className={bat.flip ? "bat-cross bat-cross-rtl" : "bat-cross"}
        style={{ ...style, top: `${bat.y}%`, "--scale": bat.scale, "--bob": `${bat.dy}vh` } as React.CSSProperties}
      >
        <BatShape className="bat-shape" style={{ width: `${bat.scale * 3.4}rem`, transform: bat.flip ? "scaleX(-1)" : undefined }} />
      </div>
    );
  }
  return (
    <div data-testid="bat" className="bat-fly" style={style}>
      <BatShape className="bat-shape" style={{ width: "4rem" }} />
    </div>
  );
}

/** Full-screen overlay. Bats leave it on their own after the longest flight ends. */
export function BatOverlay() {
  const bats = useHaunt((s) => s.bats);
  const burstKey = useHaunt((s) => s.burstKey);
  const flashKey = useHaunt((s) => s.flashKey);
  const clearBats = useHaunt((s) => s.clearBats);

  React.useEffect(() => {
    if (bats.length === 0) return;
    const longest = Math.max(...bats.map((b) => b.delay + b.dur));
    const t = window.setTimeout(clearBats, longest * 1000 + 300);
    return () => window.clearTimeout(t);
  }, [bats, clearBats]);

  const hasFly = bats.some((b) => b.kind === "fly");

  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[70] overflow-hidden" data-testid="bat-overlay">
      {hasFly && <div key={`flash-${flashKey}`} className="scare-vignette" />}
      {bats.map((b) => (
        <FlyingBat key={`${burstKey}-${b.id}`} bat={b} />
      ))}
    </div>
  );
}
