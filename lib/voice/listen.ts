/**
 * Voice in any browser: the microphone is watched for speech, each spoken phrase is recorded on its own,
 * and the phrase is turned into text by the server (/api/transcribe, Whisper). No browser speech API needed.
 */

export interface Segment {
  blob: Blob;
  ms: number;
}

export interface ListenOptions {
  /** Silence that ends a phrase. */
  silenceMs?: number;
  /** A phrase never runs longer than this. */
  maxMs?: number;
  /** Shorter bursts (a cough, a click) are ignored. */
  minSpeechMs?: number;
  onSegment: (s: Segment) => void;
  /** 0..1 loudness, for a level meter. */
  onLevel?: (level: number) => void;
  onSpeaking?: (speaking: boolean) => void;
}

export function friendlyMicError(err: unknown): string {
  const name = (err as { name?: string })?.name ?? "";
  if (name === "NotAllowedError" || name === "SecurityError") return "Microphone access is blocked. Allow it from the icon in the address bar, then try again.";
  if (name === "NotFoundError" || name === "OverconstrainedError") return "No microphone was found.";
  if (name === "NotReadableError") return "Another app is using the microphone.";
  if (typeof navigator !== "undefined" && !navigator.mediaDevices) return "Voice needs a secure page (https or localhost).";
  return "The microphone could not start.";
}

function pickMime(): string | undefined {
  if (typeof MediaRecorder === "undefined") return undefined;
  for (const t of ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"]) if (MediaRecorder.isTypeSupported(t)) return t;
  return undefined;
}

/** Listens until stopped. Each phrase becomes a Segment. Returns a stop function. */
export async function listen(opts: ListenOptions): Promise<() => void> {
  if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error("no mediaDevices"), { name: "SecurityError" });
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AC();
  const src = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 1024;
  src.connect(analyser);
  const buf = new Float32Array(analyser.fftSize);
  const mime = pickMime();
  const silenceMs = opts.silenceMs ?? 1100;
  const maxMs = opts.maxMs ?? 15_000;
  const minSpeechMs = opts.minSpeechMs ?? 350;

  let floor = 0.01;
  let speaking = false;
  let started = 0;
  let lastLoud = 0;
  let loudMs = 0;
  let rec: MediaRecorder | null = null;
  let chunks: Blob[] = [];
  let stopped = false;

  const begin = () => {
    chunks = [];
    rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const thisLoud = () => loudMs;
    const startedAt = performance.now();
    rec.onstop = () => {
      const ms = performance.now() - startedAt;
      if (thisLoud() >= minSpeechMs && chunks.length) opts.onSegment({ blob: new Blob(chunks, { type: rec?.mimeType || mime || "audio/webm" }), ms });
    };
    rec.start();
  };
  const end = () => {
    if (rec && rec.state !== "inactive") rec.stop();
    rec = null;
  };

  const timer = window.setInterval(() => {
    if (stopped) return;
    analyser.getFloatTimeDomainData(buf);
    let sum = 0;
    for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
    const rms = Math.sqrt(sum / buf.length);
    const threshold = Math.max(0.012, floor * 2.6);
    const now = performance.now();
    opts.onLevel?.(Math.min(1, rms / 0.12));
    if (rms > threshold) {
      lastLoud = now;
      if (!speaking) {
        speaking = true;
        started = now;
        loudMs = 0;
        opts.onSpeaking?.(true);
        begin();
      }
      loudMs += 50;
    } else if (!speaking) {
      // Learn the room's noise while nobody speaks.
      floor = floor * 0.95 + rms * 0.05;
    }
    if (speaking && (now - lastLoud > silenceMs || now - started > maxMs)) {
      speaking = false;
      opts.onSpeaking?.(false);
      end();
    }
  }, 50);

  return () => {
    stopped = true;
    window.clearInterval(timer);
    end();
    stream.getTracks().forEach((t) => t.stop());
    void ctx.close();
  };
}

export async function transcribe(blob: Blob): Promise<string> {
  const ext = blob.type.includes("mp4") ? "m4a" : blob.type.includes("ogg") ? "ogg" : "webm";
  const form = new FormData();
  form.set("audio", new File([blob], `voice.${ext}`, { type: blob.type.split(";")[0] }));
  const res = await fetch("/api/transcribe", { method: "POST", body: form });
  const data = (await res.json().catch(() => ({}))) as { text?: string; error?: string };
  if (!res.ok) throw new Error(data.error || "The voice service did not answer.");
  return data.text ?? "";
}

/**
 * "Mirror, mirror" or "Mirror, mirror on the wall", then the question.
 * Whisper may clip the first sound, so a phrase whose first two words include "mirror" counts.
 * Returns null if the phrase is not for the mirror, otherwise what was asked (possibly empty).
 */
export function parseWake(text: string): string | null {
  const t = text.trim();
  const m = /^\W*(?:\w+\W+)?(?:mirror|mira|mirra)\b\W*(?:(?:mirror|mira|mirra)\b\W*)?(?:on\s+(?:the|this)\s+wall\b\W*)?(.*)$/i.exec(t);
  if (!m) return null;
  // Must actually say "mirror" twice, or "mirror ... on the wall": one stray "mirror" in a sentence does not wake it.
  const words = t.toLowerCase().match(/\b(mirror|mira|mirra)\b/g) ?? [];
  if (words.length < 2 && !/on\s+(the|this)\s+wall/i.test(t)) return null;
  return m[1].replace(/^[,.!?\s]+/, "").trim();
}

/** Strip a leading "mirror, mirror" from typed or spoken text, so it is never sent as part of the question. */
export function stripWake(text: string): string {
  const asked = parseWake(text);
  return asked === null ? text.trim() : asked;
}

/**
 * While the mirror is open and listening, every phrase is a question, with no "Mirror, mirror" needed.
 * Whisper turns room noise into stock phrases ("Thank you.", "you"), so those are dropped, and a few
 * plain words end the conversation.
 */
export type ConversationTurn = { kind: "ask"; text: string } | { kind: "farewell" } | { kind: "stop" } | { kind: "ignore" };

const NOISE = /^(thank you( very much)?|thanks( for watching)?|you|bye|okay|ok|yeah|hmm+|uh+|um+|so|oh)[.!?…]*$/i;
const FAREWELL = /^(that'?s all|that is all|goodbye|good ?bye,? mirror|good night|close( the)? mirror|go away|never ?mind)[.!?…]*$/i;
const STOP = /^(stop listening|stop|mute|be quiet)[.!?…]*$/i;

export function conversationTurn(raw: string): ConversationTurn {
  const text = stripWake(raw).replace(/\s+/g, " ").trim();
  if (!text || /^[\s.,!?…-]*$/.test(text)) return { kind: "ignore" };
  if (STOP.test(text)) return { kind: "stop" };
  if (FAREWELL.test(text)) return { kind: "farewell" };
  if (NOISE.test(text)) return { kind: "ignore" };
  // One stray word is almost always noise or a half-heard phrase. A real question has at least two.
  if (text.split(" ").length < 2 && !text.endsWith("?")) return { kind: "ignore" };
  return { kind: "ask", text };
}
