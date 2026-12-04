/**
 * A model can say the same thing twice in one turn: once before a tool call and again after it, or the
 * same card proposed twice. The chat shows each thing once. These are display rules only; nothing is
 * removed from the conversation itself.
 */

const MIN_REPEAT = 12; // shorter than this, a repeat is more likely deliberate ("Yes.") than an echo

const norm = (s: string) => s.replace(/\s+/g, " ").trim().toLowerCase();

/** "A. A." becomes "A." when the text is one thing said twice in a row. Anything else is returned untouched. */
export function collapseRepeat(text: string): string {
  const t = text.trim();
  if (t.length < MIN_REPEAT * 2) return text;
  const mid = Math.floor(t.length / 2);
  for (let i = mid - 3; i <= mid + 3; i++) {
    const a = t.slice(0, i).trim();
    const b = t.slice(i).trim();
    if (a.length >= MIN_REPEAT && norm(a) === norm(b)) return a;
  }
  return text;
}

interface PartLike {
  type: string;
  text?: string;
  data?: unknown;
  output?: unknown;
  input?: unknown;
}

const isCard = (v: unknown): v is { type: string } => !!v && typeof v === "object" && typeof (v as { type?: unknown }).type === "string";

/**
 * The parts of one assistant message with repeats dropped: text that restates earlier text (or is the
 * beginning of it, while a repeat is still streaming in), and a proposal or button identical to one already shown.
 */
export function uniqueParts<T extends PartLike>(parts: T[]): T[] {
  const texts: string[] = [];
  const cards = new Set<string>();
  const out: T[] = [];
  for (const part of parts) {
    if (part.type === "text") {
      const text = collapseRepeat(part.text ?? "");
      const key = norm(text);
      if (key.length >= MIN_REPEAT && texts.some((t) => t === key || t.startsWith(key))) continue;
      if (key) texts.push(key);
      out.push(text === part.text ? part : { ...part, text });
      continue;
    }
    // A proposal or a navigate button arrives as a data part or as a tool's output. The same one is shown once.
    // The live navigate tool has no output: its button is built from its input, so that is what identifies it.
    let key: string | null = null;
    if (part.type === "tool-navigate" && part.input) key = `navigate-input:${JSON.stringify(part.input)}`;
    else {
      const card = part.type.startsWith("data-") ? part.data : part.type.startsWith("tool-") ? part.output : null;
      if (isCard(card)) key = `${card.type}:${JSON.stringify(card)}`;
    }
    if (key) {
      if (cards.has(key)) continue;
      cards.add(key);
    }
    out.push(part);
  }
  return out;
}

/** The answer as plain text, without repeats, for reading aloud. */
export function answerText(parts: PartLike[]): string {
  return uniqueParts(parts)
    .filter((p) => p.type === "text")
    .map((p) => p.text ?? "")
    .join(" ")
    .trim();
}

/** How long an identical question is treated as the same one. */
export const RESEND_WINDOW_MS = 2500;

/**
 * False when this send would repeat one already on its way: an answer is still being written, or the
 * same words went out a moment ago. The user typed it once, so it goes out once.
 */
export function shouldSend(status: string, last: { text: string; at: number }, text: string, now: number): boolean {
  if (status === "submitted" || status === "streaming") return false;
  return !(text === last.text && now - last.at < RESEND_WINDOW_MS);
}
