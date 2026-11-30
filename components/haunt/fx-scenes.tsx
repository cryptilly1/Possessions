"use client";

import { useRouter } from "next/navigation";
import * as React from "react";
import { Apparition } from "./apparition";
import { formatMoney } from "@/lib/engine";
import { cue } from "@/lib/haunt/audio";
import { useFx, type Descent, type Exorcism } from "@/lib/haunt/fx-store";
import { FEEDER_CREATURE } from "@/components/art/creature";
import { useHouseContext } from "@/lib/repo/house-provider";

const RUNES = "ᚦᛉᛟᚱᛞᚹᛋᛏᛒᛗᛚᛜ";

/**
 * The exorcism itself: a binding circle draws, the creature thrashes inside it, then it is torn into
 * a vortex, and what it fed on comes back. About three seconds. Click or Escape to skip.
 */
function ExorcismScene({ e }: { e: Exorcism }) {
  const end = useFx((s) => s.endExorcism);
  const { snapshot } = useHouseContext();
  const p = snapshot?.possessions.find((x) => x.id === e.possessionId);
  const kind = p?.kind === "feeder" ? FEEDER_CREATURE[p.subtype] : "shade";
  React.useEffect(() => {
    cue.exorcism();
    const t = window.setTimeout(end, 5200);
    const onKey = (k: KeyboardEvent) => k.key === "Escape" && end();
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("keydown", onKey);
    };
  }, [end]);
  const ticks = Array.from({ length: 12 }, (_, i) => i);
  return (
    <div className="fx-exorcism fixed inset-0 z-[85] grid place-items-center" role="status" aria-live="assertive" onClick={end} data-testid="exorcism-scene">
      <div className="fx-exo-dark absolute inset-0" />
      <div className="fx-exo-stage relative size-[min(78vw,30rem)]">
        <svg viewBox="-100 -100 200 200" className="fx-exo-circle absolute inset-0 size-full" aria-hidden>
          <circle r="92" className="fx-exo-line" style={{ "--len": 578 } as React.CSSProperties} />
          <circle r="80" className="fx-exo-line fx-exo-line-2" style={{ "--len": 503 } as React.CSSProperties} />
          <polygon points="0,-72 62.4,36 -62.4,36" className="fx-exo-line fx-exo-line-3" style={{ "--len": 375 } as React.CSSProperties} />
          <circle r="36" className="fx-exo-line fx-exo-line-3" style={{ "--len": 227 } as React.CSSProperties} />
          {Array.from({ length: 24 }, (_, i) => {
            const a = (i / 24) * Math.PI * 2;
            return <line key={i} x1={Math.cos(a) * 92} y1={Math.sin(a) * 92} x2={Math.cos(a) * (i % 2 ? 97 : 101)} y2={Math.sin(a) * (i % 2 ? 97 : 101)} className="fx-exo-line fx-exo-line-2" style={{ "--len": 10 } as React.CSSProperties} />;
          })}
          {ticks.map((i) => {
            const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
            return (
              <text key={i} x={Math.cos(a) * 86} y={Math.sin(a) * 86 + 3} className="fx-exo-rune" style={{ animationDelay: `${0.35 + i * 0.05}s` }} textAnchor="middle" transform={`rotate(${(i / 12) * 360} ${Math.cos(a) * 86} ${Math.sin(a) * 86})`}>
                {RUNES[i]}
              </text>
            );
          })}
        </svg>
        <div className="fx-exo-vortex absolute inset-[18%] rounded-full" aria-hidden />
        <div className="fx-exo-creature absolute inset-[22%] overflow-hidden rounded-full" aria-label={`The ${kind} that fed on ${e.name}`}>
          <Apparition scream className="size-full" width={260} height={260} />
        </div>
      </div>
      <div className="fx-exo-flash pointer-events-none absolute inset-0" aria-hidden />
      <div className="fx-exo-verdict absolute inset-x-0 bottom-[14%] flex flex-col items-center gap-2 px-4 text-center">
        <p className="font-display text-3xl tracking-[0.12em] text-[#ece6cf] md:text-4xl">{e.name} is gone.</p>
        {e.recoveredMinor > 0 && (
          <p className="fx-exo-gold font-display text-2xl tabular-nums md:text-3xl">+{formatMoney(e.recoveredMinor, e.currency)} a year, back in your hands</p>
        )}
        <p className="text-xs uppercase tracking-[0.3em] text-white/50">Now cancel it for real, using the steps in the rite</p>
      </div>
      {Array.from({ length: 14 }, (_, i) => (
        <span key={i} aria-hidden className="fx-coin" style={{ left: `${30 + ((i * 37) % 40)}%`, animationDelay: `${2.35 + ((i * 13) % 7) / 10}s` }} />
      ))}
    </div>
  );
}

/** Investigate: the page goes dark and a lantern opens from where you clicked, as you go down. */
function DescentScene({ d }: { d: Descent }) {
  const router = useRouter();
  const end = useFx((s) => s.endDescent);
  React.useEffect(() => {
    cue.descend();
    const go = window.setTimeout(() => router.push(d.href), 380);
    const done = window.setTimeout(end, 1500);
    return () => {
      window.clearTimeout(go);
      window.clearTimeout(done);
    };
  }, [d, router, end]);
  return (
    <div
      aria-hidden
      className="fx-descent pointer-events-none fixed inset-0 z-[85]"
      style={{ "--x": `${d.x}px`, "--y": `${d.y}px` } as React.CSSProperties}
      data-testid="descent-scene"
    />
  );
}

export function FxScenes() {
  const exorcism = useFx((s) => s.exorcism);
  const descent = useFx((s) => s.descent);
  return (
    <>
      {exorcism && <ExorcismScene key={exorcism.id} e={exorcism} />}
      {descent && <DescentScene key={descent.id} d={descent} />}
    </>
  );
}
