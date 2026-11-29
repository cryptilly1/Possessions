"use client";

import * as React from "react";

/* Minimal typing for the Web Speech API, which TypeScript's DOM lib does not ship. */
interface RecognitionResultEvent {
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
}
interface Recognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start(): void;
  stop(): void;
  onresult: ((e: RecognitionResultEvent) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
}
type RecognitionCtor = new () => Recognition;

function recognitionCtor(): RecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export const voiceSupported = () => recognitionCtor() !== null;

/** Speech to text for the Confessor input. Interim text streams into `onText`. */
export function useDictation(onText: (text: string, final: boolean) => void) {
  const [listening, setListening] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const ref = React.useRef<Recognition | null>(null);
  const cb = React.useRef(onText);
  React.useEffect(() => {
    cb.current = onText;
  });

  const stop = React.useCallback(() => ref.current?.stop(), []);

  const start = React.useCallback(() => {
    const Ctor = recognitionCtor();
    if (!Ctor) return setError("Voice input is not supported in this browser.");
    const rec = new Ctor();
    rec.lang = navigator.language || "en-US";
    rec.interimResults = true;
    rec.continuous = false;
    rec.onresult = (e) => {
      const last = e.results[e.results.length - 1];
      cb.current(last[0].transcript, last.isFinal);
    };
    rec.onerror = (e) => {
      setError(e.error === "not-allowed" ? "Microphone access was blocked." : `Voice error: ${e.error}`);
      setListening(false);
    };
    rec.onend = () => setListening(false);
    ref.current = rec;
    setError(null);
    setListening(true);
    rec.start();
  }, []);

  React.useEffect(() => () => ref.current?.stop(), []);
  return { listening, error, start, stop };
}

/** Read an answer aloud. Off by default, per the accessibility rule that sound is opt-in. */
export function speak(text: string) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text.replace(/\s+/g, " ").slice(0, 600));
  u.rate = 0.95;
  window.speechSynthesis.speak(u);
}

export function stopSpeaking() {
  if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
}
