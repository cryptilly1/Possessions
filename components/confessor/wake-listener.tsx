"use client";

import { Ear, EarOff } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { play } from "@/lib/haunt/audio";
import { useUi } from "@/lib/ui-store";
import { friendlyMicError, listen, parseWake, transcribe } from "@/lib/voice/listen";

/** How long after "Mirror, mirror" the next phrase counts as the question. */
const AWAKE_MS = 9000;

/**
 * "Mirror, mirror (on the wall)" opens the Confessor and asks whatever follows.
 * Off until the person turns it on. While on, each short phrase is sent to the server to be transcribed;
 * anything that is not addressed to the mirror is dropped there and then.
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
      play("whisper", { volume: 0.25, duration: 1.2, reverb: 0.6 });
      useUi.getState().openConfessor(q || undefined);
    };
    void listen({
      silenceMs: 900,
      maxMs: 9000,
      minSpeechMs: 300,
      onLevel: (l) => setLevel(l),
      onSpeaking: setHearing,
      onSegment: async (seg) => {
        // Long speech is conversation, not a question for the mirror. Skip it and save the call.
        if (seg.ms > 9000 || inFlight) return;
        inFlight = true;
        try {
          const text = await transcribe(seg.blob);
          const asked = parseWake(text);
          if (asked !== null) {
            if (asked) ask(asked);
            else {
              awakeUntil = Date.now() + AWAKE_MS;
              ask("");
              toast("The mirror is listening…", { description: "Ask your question." });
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
