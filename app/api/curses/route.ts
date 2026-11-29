import { NextResponse } from "next/server";
import { z } from "zod";
import { cpscRecallSchema, matchRecalls, type CpscRecall } from "@/lib/curses/cpsc";
import { FIXTURE_RECALLS } from "@/lib/curses/fixtures";
import { rateLimit, clientIp } from "@/lib/server/rate-limit";

export const runtime = "nodejs";

const bodySchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string().max(80),
        name: z.string().max(120),
        brand: z.string().max(60).optional(),
        model: z.string().max(60).optional(),
      }),
    )
    .max(25),
});

const CPSC = "https://www.saferproducts.gov/RestWebServices/Recall";
const TTL_MS = 6 * 60 * 60 * 1000;
const cache = new Map<string, { at: number; recalls: CpscRecall[] }>();

async function recallsForBrand(brand: string): Promise<{ recalls: CpscRecall[]; live: boolean }> {
  const key = brand.toLowerCase();
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return { recalls: hit.recalls, live: true };
  try {
    const res = await fetch(`${CPSC}?format=json&RecallTitle=${encodeURIComponent(brand)}`, {
      signal: AbortSignal.timeout(8000),
      headers: { accept: "application/json" },
    });
    if (!res.ok) throw new Error(`CPSC ${res.status}`);
    const raw = (await res.json()) as unknown[];
    const recalls = raw.flatMap((r) => {
      const p = cpscRecallSchema.safeParse(r);
      return p.success ? [p.data] : [];
    });
    cache.set(key, { at: Date.now(), recalls });
    return { recalls, live: true };
  } catch {
    // The public API is occasionally slow. Fall back to the bundled real recall so the demo never breaks.
    return { recalls: FIXTURE_RECALLS, live: false };
  }
}

/** Matches owned objects against official recalls. Keyless: the CPSC feed is public. */
export async function POST(req: Request) {
  const limited = rateLimit(`curses:${clientIp(req)}`, 30, 600);
  if (!limited.ok) {
    return NextResponse.json({ error: "Too many scans. Try again in a few minutes." }, { status: 429 });
  }
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });

  const items = parsed.data.items.filter((i) => i.brand && i.model);
  const brands = [...new Set(items.map((i) => i.brand!.trim()).filter(Boolean))];
  const results = await Promise.all(brands.map(recallsForBrand));
  const live = results.every((r) => r.live);
  const recalls = [...new Map(results.flatMap((r) => r.recalls).map((r) => [r.RecallID, r])).values()];

  const curses = matchRecalls(items, recalls, new Date());
  return NextResponse.json({ curses, checked: items.length, live });
}
