import { z } from "zod";
import type { Feeder } from "@/lib/domain/types";
import { lifetimeSpend, monthsActive } from "./feeders";
import { formatMoney } from "./money";
import { formatDate, monthsBetween, toDate } from "./time";

/**
 * A death certificate for an exorcised subscription. It holds only what is printed on it, so it can
 * travel inside a share link and be opened by anyone, with no House, account or server behind it.
 */
export const certificateSchema = z.object({
  v: z.literal(1),
  name: z.string().min(1).max(80),
  kind: z.string().max(40),
  born: z.string().max(40),
  died: z.string().max(40),
  months: z.number().int().min(0).max(1200),
  consumed: z.string().max(30),
  saved: z.string().max(30),
  cause: z.string().max(120),
  tricks: z.array(z.string().max(40)).max(8),
  epitaph: z.string().max(140),
  number: z.string().regex(/^PSN-[A-Z0-9]{6}$/),
});
export type Certificate = z.infer<typeof certificateSchema>;

const SUBTYPE: Record<Feeder["subtype"], string> = {
  streaming: "Streaming subscription",
  software: "Software subscription",
  apps: "App subscription",
  cloud: "Cloud storage subscription",
  fitness: "Wellness subscription",
  news: "News subscription",
  other: "Subscription",
};

const EPITAPHS = [
  "It was never free.",
  "Gone, but no longer billed.",
  "It renewed one time too many.",
  "Fed on forgetting.",
  "Rest in peace. Stop charging.",
  "It asked for nothing but your card number.",
];

/** A small stable hash, so the same death always gets the same number and epitaph. */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

export function deathCertificate(f: Feeder): Certificate | null {
  if (f.status !== "defeated" || !f.defeatedAt) return null;
  const died = toDate(f.defeatedAt);
  const h = hash(`${f.id}|${f.defeatedAt}`);
  const history = [...f.priceHistory].sort((a, b) => a.at.localeCompare(b.at));
  const first = history[0]?.amountMinor ?? f.amountMinor;
  const last = history.at(-1)?.amountMinor ?? f.amountMinor;
  const unused = f.lastUsedAt ? monthsBetween(f.lastUsedAt, died) : null;
  const tricks = (f.exitTricks ?? []).slice(0, 8);

  let cause = "Exorcised by the one it fed on.";
  if (unused !== null && unused >= 2) cause = `Starvation. Unused for ${unused} months.`;
  else if (last > first) cause = `Greed. It grew from ${formatMoney(first, f.currency)} to ${formatMoney(last, f.currency)}.`;

  return {
    v: 1,
    name: f.name.slice(0, 80),
    kind: SUBTYPE[f.subtype],
    born: formatDate(f.startedAt),
    died: formatDate(f.defeatedAt),
    months: monthsActive(f, died),
    consumed: formatMoney(lifetimeSpend(f, died), f.currency),
    saved: formatMoney(f.recoveredMinor ?? 0, f.currency),
    cause,
    tricks,
    epitaph: tricks.length ? `It tried ${tricks.length} trick${tricks.length === 1 ? "" : "s"} on the way out. None worked.` : EPITAPHS[h % EPITAPHS.length],
    number: `PSN-${(h % 2176782336).toString(36).toUpperCase().padStart(6, "0").slice(-6)}`,
  };
}

/** URL-safe base64 of the certificate's JSON. Unicode names survive the trip. */
export function encodeCertificate(c: Certificate): string {
  const bytes = new TextEncoder().encode(JSON.stringify(c));
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Never throws. Anything that does not read as a certificate is refused. */
export function decodeCertificate(data: string | null | undefined): Certificate | null {
  if (!data || data.length > 4000) return null;
  try {
    const bin = atob(data.replace(/-/g, "+").replace(/_/g, "/"));
    const json = new TextDecoder().decode(Uint8Array.from(bin, (ch) => ch.charCodeAt(0)));
    const r = certificateSchema.safeParse(JSON.parse(json));
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}

export const certificateUrl = (origin: string, c: Certificate) => `${origin}/certificate?d=${encodeCertificate(c)}`;
