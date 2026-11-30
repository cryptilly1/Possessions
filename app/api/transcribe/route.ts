import { clientIp, envInt, rateLimit } from "@/lib/server/rate-limit";

export const runtime = "nodejs";
export const maxDuration = 30;

/** A spoken message is a few seconds. This caps a clip at roughly a minute of compressed audio. */
const MAX_AUDIO_BYTES = 1_500_000;
const AUDIO_TYPES = /^audio\/(webm|ogg|mp4|mpeg|wav|x-m4a|aac)/;

/**
 * Voice for the Confessor in any browser: a short recording comes in, text goes out.
 * The audio is passed to Groq's Whisper and never stored.
 */
export async function POST(req: Request) {
  const rl = rateLimit(`transcribe:${clientIp(req)}`, envInt(process.env.TRANSCRIBE_RATE_LIMIT, 40), 600);
  if (!rl.ok) return Response.json({ error: "Too many voice messages. Wait a few minutes." }, { status: 429 });

  const key = process.env.GROQ_API_KEY;
  if (!key) return Response.json({ error: "Voice needs an AI key on the server." }, { status: 503 });

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return Response.json({ error: "Invalid recording." }, { status: 400 });
  }
  const audio = form.get("audio");
  if (!(audio instanceof File) || audio.size === 0) return Response.json({ error: "No recording was sent." }, { status: 400 });
  if (audio.size > MAX_AUDIO_BYTES) return Response.json({ error: "That recording is too long." }, { status: 413 });
  if (!AUDIO_TYPES.test(audio.type)) return Response.json({ error: "Unsupported recording format." }, { status: 415 });

  const body = new FormData();
  body.set("file", audio, audio.name || "voice.webm");
  body.set("model", process.env.GROQ_STT_MODEL || "whisper-large-v3-turbo");
  body.set("response_format", "json");
  body.set("temperature", "0");
  // Names the model will hear often, so it spells them the House's way.
  body.set("prompt", "Mirror, mirror on the wall. Possession, the House, feeders, wards, curses, rituals, exorcise, Dungeon, Confessor.");

  try {
    const res = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}` },
      body,
      signal: AbortSignal.timeout(25_000),
    });
    if (!res.ok) return Response.json({ error: "The voice service did not answer. Type instead." }, { status: 502 });
    const data = (await res.json()) as { text?: string };
    return Response.json({ text: (data.text ?? "").trim().slice(0, 2000) });
  } catch {
    return Response.json({ error: "The voice service did not answer. Type instead." }, { status: 502 });
  }
}
