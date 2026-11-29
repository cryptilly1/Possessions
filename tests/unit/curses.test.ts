import { beforeEach, describe, expect, it, vi } from "vitest";
import { matchesRecall, matchRecalls, curseId, cpscRecallSchema } from "@/lib/curses/cpsc";
import { TOSHIBA_RECALL } from "@/lib/curses/fixtures";
import { envInt, rateLimit, resetRateLimits } from "@/lib/server/rate-limit";

const NOW = new Date("2026-11-29T12:00:00.000Z");
const toshiba = { id: "ward_toshiba", name: "Toshiba Satellite laptop", brand: "Toshiba", model: "PA1750-04" };

describe("recall matching", () => {
  it("matches when brand and model both appear in the recall", () => {
    expect(matchesRecall(toshiba, TOSHIBA_RECALL)).toBe(true);
  });

  it("ignores punctuation and case in the model", () => {
    expect(matchesRecall({ ...toshiba, model: "pa 1750 04", brand: "TOSHIBA" }, TOSHIBA_RECALL)).toBe(true);
  });

  it("never matches on brand alone, or without a model", () => {
    expect(matchesRecall({ ...toshiba, model: "Satellite C55" }, TOSHIBA_RECALL)).toBe(false);
    expect(matchesRecall({ ...toshiba, model: undefined }, TOSHIBA_RECALL)).toBe(false);
    expect(matchesRecall({ ...toshiba, model: "PA" }, TOSHIBA_RECALL)).toBe(false);
  });

  it("does not match another brand with the same model text", () => {
    expect(matchesRecall({ ...toshiba, brand: "Dell" }, TOSHIBA_RECALL)).toBe(false);
  });

  it("builds a deterministic curse with the real hazard and remedy", () => {
    const [c] = matchRecalls([toshiba], [TOSHIBA_RECALL], NOW);
    expect(c.id).toBe(curseId("24122", "ward_toshiba"));
    expect(c.hazard).toContain("burn and fire hazards");
    expect(c.remedy).toContain("free replacement");
    expect(c.status).toBe("active");
    expect(matchRecalls([toshiba], [TOSHIBA_RECALL, TOSHIBA_RECALL], NOW)).toHaveLength(1);
  });

  it("parses a raw CPSC record and tolerates missing fields", () => {
    const parsed = cpscRecallSchema.safeParse({ RecallID: 1, RecallNumber: "1", Products: [{ Name: "Thing" }] });
    expect(parsed.success).toBe(true);
    expect(cpscRecallSchema.safeParse({ nope: true }).success).toBe(false);
  });
});

describe("envInt", () => {
  it("uses the default for blank, missing or malformed values, and honours real ones including 0", () => {
    expect(envInt(undefined, 20)).toBe(20);
    expect(envInt("", 20)).toBe(20);
    expect(envInt("   ", 20)).toBe(20);
    expect(envInt("abc", 20)).toBe(20);
    expect(envInt("-5", 20)).toBe(20);
    expect(envInt("1.5", 20)).toBe(20);
    expect(envInt("7", 20)).toBe(7);
    expect(envInt("0", 20)).toBe(0);
  });
});

describe("rate limiter", () => {
  beforeEach(resetRateLimits);

  it("allows up to the max, then blocks, then resets after the window", () => {
    const t = 1_000_000;
    expect(rateLimit("a", 2, 60, t).ok).toBe(true);
    expect(rateLimit("a", 2, 60, t).ok).toBe(true);
    expect(rateLimit("a", 2, 60, t).ok).toBe(false);
    expect(rateLimit("b", 2, 60, t).ok).toBe(true);
    expect(rateLimit("a", 2, 60, t + 61_000).ok).toBe(true);
  });

  it("blocks everything when the max is zero", () => {
    expect(rateLimit("z", 0, 60, 1).ok).toBe(false);
    expect(rateLimit("z", 0, 60, 2).ok).toBe(false);
  });
});

describe("POST /api/curses", () => {
  beforeEach(() => {
    resetRateLimits();
    vi.restoreAllMocks();
  });
  const call = async (body: unknown) => {
    vi.resetModules(); // fresh in-memory cache and rate limiter per call
    const { POST } = await import("@/app/api/curses/route");
    return POST(new Request("http://x/api/curses", { method: "POST", body: JSON.stringify(body), headers: { "x-forwarded-for": "1.1.1.1" } }));
  };

  it("matches against the live feed", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify([TOSHIBA_RECALL]), { status: 200 })));
    const res = await call({ items: [toshiba] });
    const json = await res.json();
    expect(json.live).toBe(true);
    expect(json.curses[0].recallNumber).toBe("24122");
  });

  it("falls back to the bundled recall when the feed is down", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("offline"); }));
    const res = await call({ items: [toshiba] });
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.live).toBe(false);
    expect(json.curses[0].recallNumber).toBe("24122");
  });

  it("rejects malformed input", async () => {
    expect((await call({ items: "nope" })).status).toBe(400);
    expect((await call({ items: Array.from({ length: 30 }, (_, i) => ({ id: `${i}`, name: "x" })) })).status).toBe(400);
  });

  it("skips objects without brand and model", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const res = await call({ items: [{ id: "a", name: "Couch" }] });
    expect((await res.json()).checked).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
