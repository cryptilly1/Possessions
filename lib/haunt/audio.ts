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
  fadeIn?: number;
}

export interface Voice {
  stop: (fade?: number) => void;
}

const SILENT: Voice = { stop: () => {} };

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let reverbIn: GainNode | null = null;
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

export function setSoundEnabled(on: boolean) {
  enabled = on;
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
  }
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
      p.pan.value = o.pan;
      gain.connect(p);
      node = p;
    }
    node.connect(master);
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
  exorcism() {
    play("wail", { volume: 0.7, rate: 0.85, reverb: 0.6, duration: 4 });
    play("toll", { volume: 0.6, at: 1.4, reverb: 0.7 });
  },
  jumpscare() {
    sting();
    play("impact", { volume: 1, duration: 3 });
    play("wail", { volume: 1, rate: 1.25, reverb: 0.4, duration: 2.6 });
  },
  laugh(at = 0) {
    play("laugh", { volume: 0.55, at, reverb: 0.5 });
  },
};

/** Night ambience: wind on a loop, an owl or a crow now and then. */
export function startAmbient() {
  if (!ctx || ambient) return;
  const wind = play("wind", { volume: 0.12, loop: true, fadeIn: 4 });
  const state = { voices: [wind], timer: null as number | null };
  const next = () => {
    state.timer = window.setTimeout(
      () => {
        if (document.visibilityState === "visible") {
          const pick = Math.random();
          if (pick < 0.45) play("owl", { volume: 0.18, reverb: 0.6, pan: Math.random() * 1.6 - 0.8 });
          else if (pick < 0.85) play("crow", { volume: 0.22, reverb: 0.5, pan: Math.random() * 1.6 - 0.8 });
          else play("whisper", { volume: 0.25, reverb: 0.4, pan: Math.random() < 0.5 ? -0.9 : 0.9, duration: 3 });
        }
        next();
      },
      25_000 + Math.random() * 35_000,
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
