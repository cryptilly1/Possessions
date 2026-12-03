/**
 * The House's voice. Web Audio only, so sounds can be layered, pitched and sent through one reverb.
 * Browsers only allow audio after a user gesture, so nothing plays until `unlock()` runs from a click or key.
 * All recordings are CC0 from BigSoundBank (see public/sounds/CREDITS.md).
 */

export type SoundName =
  | "wind"
  | "thunder"
  | "footsteps"
  | "door"
  | "bats"
  | "wings"
  | "crow"
  | "owl"
  | "heartbeat"
  | "whisper"
  | "wail"
  | "moan"
  | "cauldron"
  | "chains"
  | "toll"
  | "impact"
  | "laugh";

export const SOUND_KEY = "possession:sound";
export const WIND_KEY = "possession:wind";
/** How loud the background wind is. Everything else (bats, whispers, scares) follows the fright level. */
export type WindLevel = "off" | "low" | "medium" | "high";
export const WIND_LEVELS: WindLevel[] = ["off", "low", "medium", "high"];
const WIND_GAIN: Record<WindLevel, number> = { off: 0, low: 0.45, medium: 1, high: 1.7 };

export interface PlayOptions {
  volume?: number;
  rate?: number;
  /** Seconds into the clip. */
  offset?: number;
  duration?: number;
  loop?: boolean;
  /** Seconds from now. */
  at?: number;
  /** 0 dry, 1 fully wet. */
  reverb?: number;
  pan?: number;
  /** Sweep across the speakers over the clip: from one pan position to another. */
  panTo?: number;
  fadeIn?: number;
  /** The background wind has its own volume, set from the header. */
  bus?: "wind";
}

export interface Voice {
  stop: (fade?: number) => void;
}

const SILENT: Voice = { stop: () => {} };

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let reverbIn: GainNode | null = null;
let windBus: GainNode | null = null;
let windLevel: WindLevel = "medium";
const buffers = new Map<SoundName, Promise<AudioBuffer | null>>();
let enabled = true;
let ambient: { voices: Voice[]; timer: number | null } | null = null;

export const audioReady = () => ctx !== null && ctx.state === "running";

/** Read the saved preference. Sound is on unless the visitor turned it off. */
export function readSoundPref(): boolean {
  try {
    return window.localStorage.getItem(SOUND_KEY) !== "off";
  } catch {
    return true;
  }
}

export function readWindLevel(): WindLevel {
  try {
    const v = window.localStorage.getItem(WIND_KEY);
    return WIND_LEVELS.includes(v as WindLevel) ? (v as WindLevel) : "medium";
  } catch {
    return "medium";
  }
}

/** Only the wind gets louder or softer. Turning everything off is Sanctum's "All sound". */
export function setWindLevel(level: WindLevel) {
  windLevel = level;
  try {
    window.localStorage.setItem(WIND_KEY, level);
  } catch {
    // Not saved. Still applies to this visit.
  }
  if (windBus && ctx) windBus.gain.setTargetAtTime(WIND_GAIN[level], ctx.currentTime, 0.25);
}

/**
 * iPhones mute Web Audio while the ring/silent switch is on silent, unless the page says it is playing media.
 * (Turning on the microphone also lifts it, which is why sound used to appear only after the ear was on.)
 * Safari 17+ has navigator.audioSession for this; older iOS needs a media element playing, so a silent one
 * loops while sound is on. Call from a tap.
 */
let silentTrack: HTMLAudioElement | null = null;
function silentWavUrl(): string {
  const rate = 8000;
  const samples = rate / 2;
  const buf = new ArrayBuffer(44 + samples);
  const v = new DataView(buf);
  const str = (o: number, t: string) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF");
  v.setUint32(4, 36 + samples, true);
  str(8, "WAVEfmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, rate, true);
  v.setUint32(28, rate, true);
  v.setUint16(32, 1, true);
  v.setUint16(34, 8, true);
  str(36, "data");
  v.setUint32(40, samples, true);
  for (let i = 0; i < samples; i++) v.setUint8(44 + i, 128); // 8-bit silence
  return URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
}
function claimPlayback(on: boolean) {
  if (typeof navigator === "undefined") return;
  const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
  if (session) {
    try {
      session.type = "playback";
    } catch {
      // Not allowed here; the silent track below covers it.
    }
    return;
  }
  // Only iOS and iPadOS need the silent track; elsewhere it would just be one more media session.
  const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  if (!ios) return;
  if (!on) {
    silentTrack?.pause();
    return;
  }
  if (!silentTrack) {
    silentTrack = new Audio(silentWavUrl());
    silentTrack.loop = true;
    silentTrack.setAttribute("playsinline", "");
  }
  void silentTrack.play().catch(() => {});
}

export function setSoundEnabled(on: boolean) {
  enabled = on;
  claimPlayback(on);
  try {
    window.localStorage.setItem(SOUND_KEY, on ? "on" : "off");
  } catch {
    // Not saved. Still applies to this visit.
  }
  if (master && ctx) master.gain.setTargetAtTime(on ? 0.9 : 0, ctx.currentTime, 0.05);
}

function impulse(c: AudioContext, seconds: number, decay: number): AudioBuffer {
  const len = Math.floor(c.sampleRate * seconds);
  const buf = c.createBuffer(2, len, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  return buf;
}

/** Call from a click or key handler. Safe to call many times. */
export function unlock(): boolean {
  if (typeof window === "undefined") return false;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    enabled = readSoundPref();
    master = ctx.createGain();
    master.gain.value = enabled ? 0.9 : 0;
    // A gentle limiter so stacked layers never clip.
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10;
    comp.ratio.value = 8;
    master.connect(comp).connect(ctx.destination);
    const conv = ctx.createConvolver();
    conv.buffer = impulse(ctx, 3.2, 2.6);
    reverbIn = ctx.createGain();
    reverbIn.connect(conv).connect(master);
    windLevel = readWindLevel();
    windBus = ctx.createGain();
    windBus.gain.value = WIND_GAIN[windLevel];
    windBus.connect(master);
  }
  claimPlayback(enabled);
  if (ctx.state === "suspended") void ctx.resume();
  return true;
}

function load(name: SoundName): Promise<AudioBuffer | null> {
  let p = buffers.get(name);
  if (!p) {
    p = fetch(`/sounds/${name}.m4a`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((data) => ctx!.decodeAudioData(data))
      .catch(() => null);
    buffers.set(name, p);
  }
  return p;
}

/** Resolves once these sounds are decoded and ready, so a scare and its sound can start on the same frame. */
export async function whenLoaded(names: SoundName[]): Promise<void> {
  if (!ctx) return;
  await Promise.all(names.map(load));
}

/** Start fetching sounds before they are needed, so the first scare lands on time. */
export function preload(names: SoundName[]) {
  if (!ctx) return;
  for (const n of names) void load(n);
}

export function play(name: SoundName, o: PlayOptions = {}): Voice {
  if (!ctx || !master || !enabled) return SILENT;
  const c = ctx;
  let src: AudioBufferSourceNode | null = null;
  let gain: GainNode | null = null;
  let stopped = false;
  void load(name).then((buf) => {
    if (!buf || stopped || !master) return;
    src = c.createBufferSource();
    src.buffer = buf;
    src.loop = !!o.loop;
    src.playbackRate.value = o.rate ?? 1;
    gain = c.createGain();
    const start = c.currentTime + (o.at ?? 0);
    const vol = o.volume ?? 0.8;
    if (o.fadeIn) {
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(vol, start + o.fadeIn);
    } else gain.gain.value = vol;
    let node: AudioNode = gain;
    if (o.pan !== undefined) {
      const p = c.createStereoPanner();
      p.pan.setValueAtTime(o.pan, start);
      if (o.panTo !== undefined) p.pan.linearRampToValueAtTime(o.panTo, start + (o.duration ?? buf.duration / (o.rate ?? 1)));
      gain.connect(p);
      node = p;
    }
    node.connect(o.bus === "wind" && windBus ? windBus : master);
    if (o.reverb && reverbIn) {
      const send = c.createGain();
      send.gain.value = o.reverb;
      node.connect(send).connect(reverbIn);
    }
    src.connect(gain);
    src.start(start, o.offset ?? 0, o.loop ? undefined : o.duration);
  });
  return {
    stop: (fade = 0.4) => {
      stopped = true;
      if (src && gain) {
        const t = c.currentTime;
        gain.gain.cancelScheduledValues(t);
        gain.gain.setValueAtTime(gain.gain.value, t);
        gain.gain.linearRampToValueAtTime(0, t + fade);
        src.stop(t + fade + 0.05);
      }
    },
  };
}

/**
 * The jumpscare hit: a detuned brass-like cluster that tears down in pitch, a noise burst and a sub drop.
 * Synthesised so it lands on the exact frame the face does.
 */
export function sting(at = 0) {
  if (!ctx || !master || !enabled) return;
  const c = ctx;
  const t = c.currentTime + at;
  const out = c.createGain();
  out.gain.setValueAtTime(0, t);
  out.gain.linearRampToValueAtTime(0.75, t + 0.012);
  out.gain.exponentialRampToValueAtTime(0.001, t + 2.2);
  const shaper = c.createWaveShaper();
  const curve = new Float32Array(1024);
  for (let i = 0; i < 1024; i++) {
    const x = (i / 1023) * 2 - 1;
    curve[i] = Math.tanh(x * 3.2);
  }
  shaper.curve = curve;
  const lp = c.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.setValueAtTime(9000, t);
  lp.frequency.exponentialRampToValueAtTime(500, t + 1.6);
  shaper.connect(lp).connect(out);
  out.connect(master);
  if (reverbIn) {
    const send = c.createGain();
    send.gain.value = 0.6;
    out.connect(send).connect(reverbIn);
  }
  for (const f of [92.5, 98, 138.6, 146.8, 207.7, 220, 311.1, 329.6]) {
    const o = c.createOscillator();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(f * 1.02, t);
    o.frequency.exponentialRampToValueAtTime(f * 0.82, t + 1.8);
    o.detune.value = (Math.random() - 0.5) * 30;
    o.connect(shaper);
    o.start(t);
    o.stop(t + 2.3);
  }
  const len = Math.floor(c.sampleRate * 0.6);
  const nb = c.createBuffer(1, len, c.sampleRate);
  const nd = nb.getChannelData(0);
  for (let i = 0; i < len; i++) nd[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  const noise = c.createBufferSource();
  noise.buffer = nb;
  const ng = c.createGain();
  ng.gain.value = 0.5;
  noise.connect(ng).connect(out);
  noise.start(t);
  const sub = c.createOscillator();
  sub.type = "sine";
  sub.frequency.setValueAtTime(70, t);
  sub.frequency.exponentialRampToValueAtTime(28, t + 1.2);
  const sg = c.createGain();
  sg.gain.setValueAtTime(0.9, t);
  sg.gain.exponentialRampToValueAtTime(0.001, t + 1.4);
  sub.connect(sg).connect(master);
  sub.start(t);
  sub.stop(t + 1.5);
}

/** Filtered noise, the raw material for fire and wind. */
function noiseBuffer(c: AudioContext, seconds: number): AudioBuffer {
  const len = Math.floor(c.sampleRate * seconds);
  const b = c.createBuffer(1, len, c.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

/** Fire: a roar of low noise with dry crackles popping over it. */
function crackle(seconds = 1.5) {
  if (!ctx || !master || !enabled) return;
  const c = ctx;
  const t0 = c.currentTime;
  const roar = c.createBufferSource();
  roar.buffer = noiseBuffer(c, seconds + 0.3);
  const lp = c.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 700;
  const rg = c.createGain();
  rg.gain.setValueAtTime(0, t0);
  rg.gain.linearRampToValueAtTime(0.35, t0 + 0.15);
  rg.gain.linearRampToValueAtTime(0.0, t0 + seconds + 0.25);
  roar.connect(lp).connect(rg).connect(master);
  roar.start(t0);
  const pop = noiseBuffer(c, 0.03);
  for (let i = 0; i < 46; i++) {
    const at = t0 + Math.random() * seconds;
    const src = c.createBufferSource();
    src.buffer = pop;
    const bp = c.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 1500 + Math.random() * 4500;
    bp.Q.value = 2;
    const g = c.createGain();
    g.gain.setValueAtTime(0.25 + Math.random() * 0.5, at);
    g.gain.exponentialRampToValueAtTime(0.001, at + 0.03);
    src.connect(bp).connect(g).connect(master);
    src.start(at);
  }
}

/** Wind: a swell of band-passed noise sweeping upward. */
function gust(seconds = 0.9) {
  if (!ctx || !master || !enabled) return;
  const c = ctx;
  const t0 = c.currentTime;
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c, seconds + 0.2);
  const bp = c.createBiquadFilter();
  bp.type = "bandpass";
  bp.Q.value = 0.8;
  bp.frequency.setValueAtTime(300, t0);
  bp.frequency.exponentialRampToValueAtTime(2200, t0 + seconds);
  const g = c.createGain();
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(0.55, t0 + seconds * 0.35);
  g.gain.linearRampToValueAtTime(0, t0 + seconds);
  src.connect(bp).connect(g).connect(master);
  src.start(t0);
}

/** Psycho-style strings: a cluster of high, detuned saws shrieking with a fast tremolo. */
function screech() {
  if (!ctx || !master || !enabled) return;
  const c = ctx;
  const t = c.currentTime;
  const out = c.createGain();
  out.gain.setValueAtTime(0, t);
  out.gain.linearRampToValueAtTime(0.32, t + 0.02);
  out.gain.setValueAtTime(0.32, t + 0.6);
  out.gain.exponentialRampToValueAtTime(0.001, t + 1.5);
  const trem = c.createGain();
  const lfo = c.createOscillator();
  lfo.frequency.value = 14;
  const depth = c.createGain();
  depth.gain.value = 0.45;
  lfo.connect(depth).connect(trem.gain);
  trem.gain.value = 0.55;
  const bp = c.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 2600;
  bp.Q.value = 0.9;
  trem.connect(bp).connect(out).connect(master);
  if (reverbIn) {
    const send = c.createGain();
    send.gain.value = 0.5;
    out.connect(send).connect(reverbIn);
  }
  for (const f of [1760, 1865, 2093, 2217]) {
    const o = c.createOscillator();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(f, t);
    o.frequency.linearRampToValueAtTime(f * 1.06, t + 1.2);
    o.connect(trem);
    o.start(t);
    o.stop(t + 1.6);
  }
  lfo.start(t);
  lfo.stop(t + 1.6);
}

/** A knock on old wood: a low thud with a dry click on top. */
function knock(at: number, loud = 1) {
  if (!ctx || !master || !enabled) return;
  const c = ctx;
  const t = c.currentTime + at;
  const o = c.createOscillator();
  o.type = "sine";
  o.frequency.setValueAtTime(140, t);
  o.frequency.exponentialRampToValueAtTime(60, t + 0.12);
  const g = c.createGain();
  g.gain.setValueAtTime(0.9 * loud, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
  o.connect(g).connect(master);
  if (reverbIn) {
    const send = c.createGain();
    send.gain.value = 0.5;
    g.connect(send).connect(reverbIn);
  }
  o.start(t);
  o.stop(t + 0.25);
  const n = c.createBufferSource();
  n.buffer = noiseBuffer(c, 0.03);
  const hp = c.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = 1800;
  const ng = c.createGain();
  ng.gain.setValueAtTime(0.4 * loud, t);
  ng.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
  n.connect(hp).connect(ng).connect(master);
  n.start(t);
}

/** Someone breathing, close, in one ear: slow inhale, slower exhale. */
function breath(pan: number, cycles = 2) {
  if (!ctx || !master || !enabled) return;
  const c = ctx;
  const t0 = c.currentTime;
  const src = c.createBufferSource();
  src.buffer = noiseBuffer(c, cycles * 3.4 + 0.5);
  const bp = c.createBiquadFilter();
  bp.type = "bandpass";
  bp.Q.value = 1.4;
  const g = c.createGain();
  g.gain.setValueAtTime(0, t0);
  for (let i = 0; i < cycles; i++) {
    const t = t0 + i * 3.4;
    // In: brighter, shorter. Out: darker, longer.
    bp.frequency.setValueAtTime(1600, t);
    g.gain.linearRampToValueAtTime(0.22, t + 0.6);
    g.gain.linearRampToValueAtTime(0.02, t + 1.2);
    bp.frequency.setValueAtTime(900, t + 1.3);
    g.gain.linearRampToValueAtTime(0.28, t + 1.9);
    g.gain.linearRampToValueAtTime(0, t + 3.2);
  }
  const p = c.createStereoPanner();
  p.pan.value = pan;
  src.connect(bp).connect(g).connect(p).connect(master);
  src.start(t0);
}

/** Pull the ambience down for a moment, then let it back. */
function duck(seconds: number) {
  if (!ctx || !master || !enabled) return;
  const g = master.gain;
  const t = ctx.currentTime;
  g.cancelScheduledValues(t);
  g.setValueAtTime(g.value, t);
  g.linearRampToValueAtTime(0.25, t + 0.05);
  g.setValueAtTime(0.25, t + seconds);
  g.linearRampToValueAtTime(0.9, t + seconds + 0.02);
}

/** Cues: what the House sounds like at each moment. One place, so timing stays consistent. */
export const cue = {
  batBurst() {
    play("bats", { volume: 0.9, reverb: 0.3 });
    play("wings", { volume: 0.8, rate: 1.15 });
    play("wings", { volume: 0.6, rate: 0.9, at: 0.25, pan: 0.5 });
  },
  batCross() {
    play("wings", { volume: 0.35, pan: -0.6 });
    play("bats", { volume: 0.25, offset: 1.2, duration: 2, pan: 0.4 });
  },
  dungeon() {
    play("chains", { volume: 0.8, reverb: 0.5 });
  },
  /** Timed to the exorcism scene: the circle hums, the creature screams into the vortex, the bell. */
  exorcism() {
    play("chains", { volume: 0.5, reverb: 0.6 });
    play("wail", { volume: 0.85, rate: 0.9, at: 1.3, reverb: 0.6, duration: 3 });
    play("toll", { volume: 0.6, at: 2.3, reverb: 0.7 });
  },
  burn() {
    crackle(1.5);
    play("moan", { volume: 0.35, rate: 1.2, reverb: 0.5, duration: 2 });
  },
  gust() {
    gust(0.9);
  },
  yawn() {
    play("moan", { volume: 0.4, rate: 1.7, duration: 1.2, reverb: 0.3 });
  },
  rest() {
    play("toll", { volume: 0.35, rate: 1.5, reverb: 0.8 });
  },
  descend() {
    play("footsteps", { volume: 0.6, rate: 1.15, duration: 1.6 });
    play("door", { volume: 0.4, rate: 0.7, reverb: 0.6 });
  },
  /** The breath before a scare: everything goes quiet. Call it just before `jumpscare`. */
  hush(seconds = 0.17) {
    duck(seconds);
  },
  jumpscare() {
    sting();
    screech();
    play("impact", { volume: 1, duration: 3 });
    play("wail", { volume: 1, rate: 1.35, reverb: 0.5, duration: 2.6, pan: -0.6, panTo: 0.6 });
  },
  /** Three knocks at the door, the last one louder. */
  /** A soft, far-off bell: "look here". */
  beckon() {
    play("toll", { volume: 0.16, duration: 2.4, reverb: 0.75, rate: 1.25 });
  },
  knocks() {
    knock(0, 0.8);
    knock(0.42, 0.85);
    knock(0.84, 1);
  },
  /** Someone breathing in one ear. */
  breathe(pan = Math.random() < 0.5 ? -0.9 : 0.9) {
    breath(pan);
  },
  /** Footsteps walking behind you, from one side of the room to the other. */
  footstepsPast() {
    const fromLeft = Math.random() < 0.5;
    play("footsteps", { volume: 0.55, reverb: 0.5, pan: fromLeft ? -1 : 1, panTo: fromLeft ? 1 : -1, offset: 1 + Math.random() * 10, duration: 5.5, fadeIn: 0.6 });
  },
  /** A quieter hit for the glimpse when you come back to the tab. */
  glimpse() {
    play("impact", { volume: 0.7, duration: 1.6 });
    play("moan", { volume: 0.6, rate: 1.4, duration: 1.2, reverb: 0.5 });
  },
  /** The Exorcist's word: a low choir-like swell and a bell. */
  banish() {
    play("toll", { volume: 0.5, rate: 0.8, reverb: 0.8 });
    play("moan", { volume: 0.35, rate: 0.6, reverb: 0.7, duration: 2 });
  },
  /** Earth breaking as something claws back up. */
  claw() {
    play("chains", { volume: 0.35, rate: 0.7, reverb: 0.4 });
    gust(0.5);
  },
  /** A whisper that crosses the room: it starts in one ear and ends in the other. */
  whisperPast() {
    const fromLeft = Math.random() < 0.5;
    play("whisper", { volume: 0.42, reverb: 0.45, pan: fromLeft ? -0.95 : 0.95, panTo: fromLeft ? 0.95 : -0.95, offset: Math.random() * 12, duration: 3.6, fadeIn: 0.4 });
  },
  laugh(at = 0) {
    play("laugh", { volume: 0.55, at, reverb: 0.5 });
  },
};

/** Night ambience: wind on a loop, an owl or a crow now and then. */
export function startAmbient() {
  if (!ctx || ambient) return;
  const wind = play("wind", { volume: 0.12, loop: true, fadeIn: 4, bus: "wind" });
  const state = { voices: [wind], timer: null as number | null };
  const next = () => {
    state.timer = window.setTimeout(
      () => {
        if (document.visibilityState === "visible") {
          const pick = Math.random();
          if (pick < 0.3) play("owl", { volume: 0.18, reverb: 0.6, pan: Math.random() * 1.6 - 0.8 });
          else if (pick < 0.55) play("crow", { volume: 0.22, reverb: 0.5, pan: Math.random() * 1.6 - 0.8 });
          else cue.whisperPast();
        }
        next();
      },
      20_000 + Math.random() * 20_000,
    );
  };
  next();
  ambient = state;
}

export function stopAmbient() {
  if (!ambient) return;
  for (const v of ambient.voices) v.stop(1.5);
  if (ambient.timer) window.clearTimeout(ambient.timer);
  ambient = null;
}
