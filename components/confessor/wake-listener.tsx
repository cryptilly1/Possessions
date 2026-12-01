"use client";

import { Ear, EarOff } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { play } from "@/lib/haunt/audio";
import { useUi } from "@/lib/ui-store";
import { conversationTurn, friendlyMicError, listen, parseWake, transcribe } from "@/lib/voice/listen";
import { mirrorIsSpeaking } from "./voice";

/** After "Mirror, mirror" alone, how long the mic waits for the question before it stops, for privacy. */
export const AWAIT_MS = 8000;

/**
 * "Mirror, mirror (on the wall)" opens the Confessor and asks whatever follows.
 * Off until the person turns it on. While on, each short phrase is sent to the server to be transcribed;
 * anything that is not addressed to the mirror is dropped there and then.
 *
 * Said alone, "Mirror, mirror" opens the mirror and waits for one question, shown as "Listening…" in the
 * mirror's input. After that question, or after a few silent seconds, the mirror stops listening: the next
 * question needs the mic button or another "Mirror, mirror". The ear itself keeps listening for the wake words.
 */
export function WakeListener() {
  const on = useUi((s) => s.wakeOn);
  const setOn = useUi((s) => s.setWakeOn);
  const awaitingUntil = useUi((s) => s.voiceAwaitingUntil);
  const [level, setLevel] = React.useState(0);
  const [hearing, setHearing] = React.useState(false);

  // A summoned mirror that hears nothing stops listening on its own.
  React.useEffect(() => {
    if (!awaitingUntil) return;
    const t = window.setTimeout(() => {
      if (useUi.getState().voiceAwaitingUntil === awaitingUntil) useUi.getState().setVoiceAwaiting(null);
    }, Math.max(0, awaitingUntil - Date.now()));
    return () => window.clearTimeout(t);
  }, [awaitingUntil]);

  React.useEffect(() => {
    if (!on) return;
    let halt: (() => void) | null = null;
    let cancelled = false;
    let inFlight = false;
    const ask = (q: string) => {
      if (!useUi.getState().confessorOpen) play("whisper", { volume: 0.25, duration: 1.2, reverb: 0.6 });
      useUi.getState().openConfessor(q || undefined);
    };
    const awaiting = () => {
      const st = useUi.getState();
      return !!st.voiceAwaitingUntil && Date.now() < st.voiceAwaitingUntil && st.confessorOpen;
    };
    void listen({
      silenceMs: 900,
      maxMs: 12_000,
      minSpeechMs: 300,
      onLevel: (l) => setLevel(l),
      onSpeaking: setHearing,
      onSegment: async (seg) => {
        // Long speech is conversation in the room, not a question for the mirror. Skip it and save the call.
        if (seg.ms > 12_000 || inFlight) return;
        // The mirror's own mic is recording, or the mirror is talking: this phrase is not for the ear.
        const st = useUi.getState();
        if (st.dictating || (st.confessorOpen && (st.confessorBusy || mirrorIsSpeaking()))) return;
        inFlight = true;
        try {
          const text = await transcribe(seg.blob);
          const asked = parseWake(text);
          if (asked !== null) {
            if (asked) {
              useUi.getState().setVoiceAwaiting(null);
              ask(asked);
            } else {
              ask("");
              useUi.getState().setVoiceAwaiting(Date.now() + AWAIT_MS);
            }
            return;
          }
          if (!awaiting()) return; // not addressed to the mirror
          const turn = conversationTurn(text);
          if (turn.kind === "ignore") return; // a cough or a stray word: keep waiting for the question
          useUi.getState().setVoiceAwaiting(null);
          if (turn.kind === "ask") ask(turn.text);
        } catch {
          // A missed phrase is not worth an error. Keep listening.
        } finally {
          inFlight = false;
        }
      },
    })
      .then((stop) => {
        if (cancelled) stop();
        else halt = stop;
      })
      .catch((e) => {
        toast.error(friendlyMicError(e));
        setOn(false);
      });
    return () => {
      cancelled = true;
      halt?.();
      setLevel(0);
      setHearing(false);
      useUi.getState().setVoiceAwaiting(null);
    };
  }, [on, setOn]);

  return (
    <Button
      variant={on ? "secondary" : "ghost"}
      size="icon"
      aria-pressed={on}
      aria-label={on ? "Stop listening for “Mirror, mirror”" : "Listen for “Mirror, mirror”"}
      title={on ? "Listening for “Mirror, mirror”. Click to stop." : "Say “Mirror, mirror” to ask the Confessor"}
      onClick={() => setOn(!on)}
      className="relative"
      data-testid="wake-toggle"
    >
      {on ? <Ear className={hearing ? "text-[#e6cf8e]" : undefined} /> : <EarOff />}
      {on && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 rounded-md ring-2 ring-[#e6cf8e]/60"
          style={{ opacity: 0.25 + level * 0.75, transform: `scale(${1 + level * 0.15})` }}
        />
      )}
    </Button>
  );
}
