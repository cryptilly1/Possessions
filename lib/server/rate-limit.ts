/**
 * Per-IP fixed-window limiter, in memory. On serverless this is per warm instance, which is a soft
 * limit by design: it stops accidental loops and casual abuse. A key-backed provider limit is the
 * hard stop, and every AI route also falls back to canned answers when the provider limit is hit.
 * Swap `store` for Upstash if you need a global limit.
 */
const store = new Map<string, { count: number; resetAt: number }>();

export function rateLimit(key: string, max: number, windowSeconds: number, now = Date.now()) {
  const entry = store.get(key);
  if (!entry || entry.resetAt <= now) {
    store.set(key, { count: 1, resetAt: now + windowSeconds * 1000 });
    if (store.size > 5000) for (const [k, v] of store) if (v.resetAt <= now) store.delete(k);
    return { ok: max >= 1, remaining: Math.max(0, max - 1), resetAt: now + windowSeconds * 1000 } as
      | { ok: true; remaining: number; resetAt: number }
      | { ok: false; remaining: number; resetAt: number };
  }
  entry.count += 1;
  return { ok: entry.count <= max, remaining: Math.max(0, max - entry.count), resetAt: entry.resetAt } as
    | { ok: true; remaining: number; resetAt: number }
    | { ok: false; remaining: number; resetAt: number };
}

export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  return fwd?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
}

/** Test helper. */
export function resetRateLimits() {
  store.clear();
}

/**
 * Read a non-negative integer from an env var. An empty, missing or malformed value falls back to the
 * default, so a blank `FOO=` line in an env file can never turn into "0" and lock everyone out.
 */
export function envInt(raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw.trim() === "") return fallback;
  const n = Number(raw);
  return Number.isInteger(n) && n >= 0 ? n : fallback;
}
