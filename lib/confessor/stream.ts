import type { UIMessageChunk, UIMessageStreamWriter } from "ai";
import type { CannedReply } from "./canned";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Write a deterministic reply as a UI message stream: streamed text, then proposal and navigation cards.
 * `paceMs` gives it the feel of a live answer. Tests pass 0.
 */
export async function writeCanned(writer: UIMessageStreamWriter, reply: CannedReply, paceMs = 14): Promise<void> {
  const id = "canned-text";
  writer.write({ type: "text-start", id });
  const words = reply.text.split(/(\s+)/);
  for (let i = 0; i < words.length; i += 3) {
    writer.write({ type: "text-delta", id, delta: words.slice(i, i + 3).join("") });
    if (paceMs) await sleep(paceMs);
  }
  writer.write({ type: "text-end", id });
  if (reply.proposal) writer.write({ type: "data-proposal", id: "canned-proposal", data: reply.proposal });
  reply.navigate?.forEach((n, i) => writer.write({ type: "data-navigate", id: `canned-nav-${i}`, data: n }));
}

const CONTENT = new Set(["text-delta", "reasoning-delta", "tool-input-start", "tool-input-available", "tool-output-available"]);

/**
 * Forward a live model stream, but if it fails before producing any content (rate limit, bad key,
 * network), report `failed` so the caller can try the next provider or the canned reply instead.
 * Once content has started, errors are passed through to the client unchanged.
 */
export async function forwardOrFail(
  stream: ReadableStream<UIMessageChunk>,
  writer: UIMessageStreamWriter,
): Promise<{ ok: true } | { ok: false; reason: string }> {
  const reader = stream.getReader();
  const held: UIMessageChunk[] = [];
  let committed = false;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value.type === "error" && !committed) {
        await reader.cancel().catch(() => {});
        return { ok: false, reason: (value as { errorText?: string }).errorText ?? "model error" };
      }
      if (committed) {
        writer.write(value);
      } else if (CONTENT.has(value.type)) {
        committed = true;
        held.forEach((c) => writer.write(c));
        writer.write(value);
      } else {
        held.push(value);
      }
    }
  } catch (e) {
    if (!committed) return { ok: false, reason: e instanceof Error ? e.message : "stream failed" };
    throw e;
  }
  if (!committed) return { ok: false, reason: "empty response" };
  return { ok: true };
}
