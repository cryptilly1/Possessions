"use client";

import * as React from "react";

import { useUi } from "@/lib/ui-store";
import { friendlyMicError, listen, stripWake, transcribe } from "@/lib/voice/listen";

/** Voice works wherever the page can record: every modern browser on https or localhost. */
export const voiceSupported = () =>
  typeof window !== "undefined" && typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices?.getUserMedia;

/**
 * Push to talk: records one spoken phrase, stops on silence, and returns the text.
 * A leading "mirror, mirror" is dropped, so it never ends up in the question.
 */
export function useDictation(onText: (text: string, final: boolean) => void) {
  const [listening, setListening] = React.useState(false);
  const [transcribing, setTranscribing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const stopRef = React.useRef<(() => void) | null>(null);
  const cb = React.useRef(onText);
  React.useEffect(() => {
    cb.current = onText;
  });
  const stop = React.useCallback(() => {
    stopRef.current?.();
    stopRef.current = null;
    setListening(false);
    useUi.getState().setDictating(false);
  }, []);
  const start = React.useCallback(async () => {
    setError(null);
    try {
      const halt = await listen({
        silenceMs: 1300,
        maxMs: 20_000,
        onSegment: async (seg) => {
          stopRef.current?.();
          stopRef.current = null;
          setListening(false);
          useUi.getState().setDictating(false);
          setTranscribing(true);
          try {
            const text = stripWake(await transcribe(seg.blob));
            if (text) cb.current(text, true);
            else setError("The mirror heard nothing. Try again, a little closer.");
          } catch (e) {
            setError(e instanceof Error ? e.message : "The voice service did not answer.");
          } finally {
            setTranscribing(false);
          }
        },
      });
      stopRef.current = halt;
      setListening(true);
      useUi.getState().setDictating(true);
    } catch (e) {
      setError(friendlyMicError(e));
      setListening(false);
      useUi.getState().setDictating(false);
    }
  }, []);
  React.useEffect(() => () => stopRef.current?.(), []);
  return { listening, transcribing, error, start, stop };
}

let lastSpeechEnded = 0;

/** Read an answer aloud. Off by default, per the accessibility rule that sound is opt-in. */
export function speak(text: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text.replace(/\s+/g, " ").slice(0, 600));
  u.rate = 0.95;
  u.onend = u.onerror = () => {
    lastSpeechEnded = Date.now();
  };
  window.speechSynthesis.speak(u);
}

/** The mirror is talking, or just stopped. A listening microphone must not take its voice for a question. */
export function mirrorIsSpeaking(): boolean {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return false;
  return window.speechSynthesis.speaking || Date.now() - lastSpeechEnded < 900;
}

export function stopSpeaking() {
  if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
}
