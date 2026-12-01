"use client";

import { Ear, EarOff } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { play } from "@/lib/haunt/audio";
import { useUi } from "@/lib/ui-store";
import { conversationTurn, friendlyMicError, listen, parseWake, transcribe } from "@/lib/voice/listen";
import { mirrorIsSpeaking } from "./voice";

/** How long after "Mirror, mirror" the next phrase counts as the question. */
const AWAKE_MS = 9000;

/**
 * "Mirror, mirror (on the wall)" opens the Confessor and asks whatever follows.
 * Off until the person turns it on. While on, each short phrase is sent to the server to be transcribed;
 * anything that is not addressed to the mirror is dropped there and then.
 *
 * Once the mirror is open, it keeps listening: every phrase is a question, no wake words needed, until
 * the mirror closes ("That's all" closes it, "Stop listening" turns the ear off). It never listens while
 * an answer is being written or read aloud, so it cannot take its own voice for a question.
 */
export function WakeListener() {
  const on = useUi((s) => s.wakeOn);
  const setOn = useUi((s) => s.setWakeOn);
  const [level, setLevel] = React.useState(0);
  const [hearing, setHearing] = React.useState(false);

  React.useEffect(() => {
    if (!on) return;
    let halt: (() => void) | null = null;
    let cancelled = false;
    let awakeUntil = 0;
    let inFlight = false;
    const ask = (q: string) => {
      // The whisper marks the mirror waking. In an open conversation it would only get in the way.
      if (!useUi.getState().confessorOpen) play("whisper", { volume: 0.25, duration: 1.2, reverb: 0.6 });
      useUi.getState().openConfessor(q || undefined);
    };
    /** The mirror is open and free to hear the next question. */
    const conversing = () => useUi.getState().confessorOpen;
    const mirrorTalking = () => useUi.getState().confessorBusy || mirrorIsSpeaking();
    void listen({
      silenceMs: 900,
      maxMs: 12_000,
      minSpeechMs: 300,
      onLevel: (l) => setLevel(l),
      onSpeaking: setHearing,
      onSegment: async (seg) => {
        // Long speech is conversation in the room, not a question for the mirror. Skip it and save the call.
        if (seg.ms > 12_000 || inFlight) return;
        if (conversing() && mirrorTalking()) return;
        inFlight = true;
        try {
          const text = await transcribe(seg.blob);
          // An answer may have started while this phrase was being read. Its question was already asked.
          if (conversing() && mirrorTalking()) return;
          const asked = parseWake(text);
          if (asked === null && conversing()) {
            const turn = conversationTurn(text);
            if (turn.kind === "ask") ask(turn.text);
            else if (turn.kind === "farewell") {
              useUi.getState().closeConfessor();
              toast("The mirror goes still.", { description: "Say “Mirror, mirror” when you need it again." });
            } else if (turn.kind === "stop") {
              useUi.getState().closeConfessor();
              setOn(false);
              toast("The mirror stopped listening.");
            }
            return;
          }
          if (asked !== null) {
            if (asked) ask(asked);
            else {
              awakeUntil = Date.now() + AWAKE_MS;
              ask("");
              toast("The mirror is listening…", { description: "Ask away. It keeps listening until you close it, or say “That's all”." });
            }
          } else if (Date.now() < awakeUntil && text.trim()) {
            awakeUntil = 0;
            ask(text.trim());
          }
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
    };
  }, [on, setOn]);

  return (
    <Button
      variant={on ? "secondary" : "ghost"}
      size="icon"
      aria-pressed={on}
      aria-label={on ? "Stop listening for “Mirror, mirror”" : "Listen for “Mirror, mirror”"}
      title={on ? "Listening for “Mirror, mirror”. While the mirror is open, just speak. Click to stop." : "Say “Mirror, mirror” to ask the Confessor"}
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
