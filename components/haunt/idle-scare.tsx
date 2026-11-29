"use client";

import * as React from "react";
import { toast } from "sonner";
import { cue, play, type Voice } from "@/lib/haunt/audio";
import { hauntEnabled, useHaunt } from "@/lib/haunt/store";
import { useIntel } from "@/lib/repo/house-provider";

const IDLE_KEY = "possession:idle-scared";
const CREEP_MS = 6500;

/** Nothing scares while the visitor is busy: a dialog is open or they are typing. */
function busy(): boolean {
  if (document.querySelector('[role="dialog"], [role="alertdialog"], [data-testid="approach"], [data-testid="cauldron"]')) return true;
  const el = document.activeElement;
  return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || (el as HTMLElement).isContentEditable);
}

/**
 * Leave the House alone too long and it notices. A heartbeat rises and the room darkens; move and it
 * backs off with a laugh. Stay still and it comes for you, then tells you what still needs doing.
 * Haunted: once per session after 90s. Terrifying: after 45s, limited only by the scare cooldown.
 */
export function IdleScare() {
  const { summary } = useIntel();
  const ready = useHaunt((s) => s.ready);
  const level = useHaunt((s) => s.level);
  const reduced = useHaunt((s) => s.reduced);
  const automated = useHaunt((s) => s.automated);
  const creeping = useHaunt((s) => s.creeping);
  const setCreeping = useHaunt((s) => s.setCreeping);
  const jumpscare = useHaunt((s) => s.jumpscare);
  const enabled = hauntEnabled({ ready, level, reduced, automated });
  const total = summary.total;
  const totalRef = React.useRef(total);
  React.useEffect(() => {
    totalRef.current = total;
  }, [total]);

  React.useEffect(() => {
    if (!enabled) return;
    const idleMs = level === "terrifying" ? 45_000 : 90_000;
    let idleTimer = 0;
    let creepTimer = 0;
    let heart: Voice | null = null;
    let whisper: Voice | null = null;
    let inCreep = false;

    const already = () => level !== "terrifying" && sessionStorage.getItem(IDLE_KEY) === "1";

    const stopCreep = () => {
      heart?.stop(0.6);
      whisper?.stop(0.4);
      heart = whisper = null;
      window.clearTimeout(creepTimer);
      inCreep = false;
      setCreeping(false);
    };

    const arm = () => {
      window.clearTimeout(idleTimer);
      if (already()) return;
      idleTimer = window.setTimeout(() => {
        if (document.visibilityState !== "visible" || busy() || useHaunt.getState().scare) return arm();
        inCreep = true;
        setCreeping(true);
        heart = play("heartbeat", { volume: 0.7, loop: true, fadeIn: 4 });
        whisper = play("whisper", { volume: 0.5, at: 2.8, reverb: 0.5, pan: -0.8, duration: 3.5 });
        creepTimer = window.setTimeout(() => {
          stopCreep();
          sessionStorage.setItem(IDLE_KEY, "1");
          const n = totalRef.current;
          jumpscare({
            reason: "idle",
            title: "You went quiet.",
            body:
              n > 0
                ? `The House doesn't like quiet. ${n} thing${n === 1 ? "" : "s"} in the Dungeon still want${n === 1 ? "s" : ""} you. Start with the worst one.`
                : "The House doesn't like quiet. Everything is in order, so it got bored.",
            action: n > 0 ? { label: "Show me", href: "/dungeon" } : { label: "Fair enough" },
          });
        }, CREEP_MS);
      }, idleMs);
    };

    const onActivity = () => {
      if (inCreep) {
        stopCreep();
        cue.laugh();
        toast("Too slow.", { description: "It was right behind you." });
      }
      arm();
    };

    const events = ["pointermove", "pointerdown", "keydown", "wheel", "touchstart"] as const;
    for (const e of events) window.addEventListener(e, onActivity, { passive: true });
    arm();
    return () => {
      for (const e of events) window.removeEventListener(e, onActivity);
      window.clearTimeout(idleTimer);
      stopCreep();
    };
  }, [enabled, level, setCreeping, jumpscare]);

  return creeping ? <div aria-hidden className="idle-creep" data-testid="idle-creep" /> : null;
}
