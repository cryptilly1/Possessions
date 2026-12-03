"use client";
import * as React from "react";
import { Volume2, VolumeX } from "lucide-react";
import { audioReady, play, unlock } from "@/lib/haunt/audio";
import { useHaunt } from "@/lib/haunt/store";

/**
 * The gate's own controls, shared by every gate: the first visit's approach and the sign-in foyer, so the
 * gate is one screen wherever you meet it.
 */

/**
 * A sign on the gate post: sound on or off. It sets the House's master sound (the same switch as Sanctum's
 * "All sound"). Turning it on is also the tap that lets the browser play sound at all, and starts the wind,
 * so you hear what you chose. On a phone this is the way to get sound before going in.
 */
export function GateSoundSign() {
  const pref = useHaunt((s) => s.sound);
  const setSound = useHaunt((s) => s.setSound);
  // Browsers keep audio locked until a tap, so "on" is only shown once it can actually be heard.
  const [unlocked, setUnlocked] = React.useState(audioReady);
  const on = pref && unlocked;
  return (
    <button
      type="button"
      data-testid="gate-sound"
      aria-pressed={on}
      onClick={(e) => {
        e.stopPropagation();
        if (on) return setSound(false);
        setUnlocked(unlock());
        setSound(true);
        play("crow", { volume: 0.5, reverb: 0.5, pan: -0.3 });
      }}
      className="gate-sign absolute left-4 top-4 z-20 flex items-center gap-2 rounded-sm border border-[#6b4a2a] bg-[#1c120b]/85 px-3 py-1.5 font-display text-xs uppercase tracking-[0.25em] text-[#e6d3b0] shadow-[0_6px_18px_rgba(0,0,0,0.6)] hover:bg-[#2a1b10] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8862a]"
    >
      {on ? <Volume2 className="size-4" aria-hidden /> : <VolumeX className="size-4" aria-hidden />}
      Sound {on ? "on" : "off"}
    </button>
  );
}

/** "Enter, if you dare", the sound hint, and the extension note, at the foot of the gate. */
export function GateCall({
  onEnter,
  onInstall,
  enterRef,
  extra,
}: {
  onEnter: () => void;
  /** Where "Install it" goes. */
  onInstall: () => void;
  enterRef?: React.Ref<HTMLButtonElement>;
  /** Anything else under the button, e.g. "Skip the walk". */
  extra?: React.ReactNode;
}) {
  return (
    <div className="absolute inset-x-0 bottom-[5%] z-10 flex flex-col items-center gap-3">
      <button
        ref={enterRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onEnter();
        }}
        className="approach-enter font-display rounded-sm border border-[#e8862a]/60 bg-black/50 px-7 py-3 text-sm tracking-[0.35em] text-[#ece6cf] uppercase hover:bg-[#e8862a]/15 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#e8862a]"
      >
        Enter, if you dare
      </button>
      <p className="text-[0.7rem] tracking-[0.2em] text-white/50 uppercase">Best with sound on</p>
      {extra}
      <p className="mt-2 max-w-md px-6 text-center text-xs leading-relaxed text-white/60" data-testid="gate-extension-note">
        Before you go in: the Exorcist travels in a browser extension.{" "}
        <button
          type="button"
          className="underline decoration-[#e8862a]/60 underline-offset-4 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e8862a]"
          onClick={(e) => {
            e.stopPropagation();
            onInstall();
          }}
        >
          Install it
        </button>
        , or in the demo try the Northwind card at the sample checkout.
      </p>
    </div>
  );
}

/** The gate's title, at the top. */
export function GateTitle({ still = true, line = "Someone left the door open…" }: { still?: boolean; line?: string }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[14%] z-10 flex flex-col items-center gap-3 px-4 text-center">
      <p className={(still ? "approach-title-still" : "approach-title") + " font-display text-2xl tracking-[0.45em] text-[#ece6cf] sm:text-3xl md:text-5xl md:tracking-[0.5em]"}>
        POSSESSIONS
      </p>
      <p className={(still ? "approach-sub-still" : "approach-sub") + " font-display text-sm tracking-[0.3em] text-[#c9bfa3]/80 md:text-base"}>{line}</p>
    </div>
  );
}

/** Top right: "Skip" the first time, "Back inside" once you have stepped out. */
export function GateSkip({ backInside, onClick }: { backInside: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className="absolute right-4 top-4 z-20 rounded-md border border-white/20 bg-black/40 px-3 py-1.5 text-xs uppercase tracking-widest text-white/80 hover:bg-black/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
    >
      {backInside ? "Back inside" : "Skip"}
    </button>
  );
}
