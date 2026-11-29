import { beforeEach, describe, expect, it, vi } from "vitest";
import type { UIMessageChunk } from "ai";
import { forwardOrFail } from "@/lib/confessor/stream";
import { buildSeed } from "@/lib/seed";
import { resetRateLimits } from "@/lib/server/rate-limit";

const NOW = new Date();
const snapshot = () => buildSeed(NOW);

async function post(body: unknown, ip = "9.9.9.9") {
  vi.resetModules();
  const { POST } = await import("@/app/api/confess/route");
  return POST(new Request("http://x/api/confess", { method: "POST", body: JSON.stringify(body), headers: { "x-forwarded-for": ip } }));
}
const user = (text: string) => ({ role: "user", parts: [{ type: "text", text }] });

/** Parse an SSE UI-message stream into text, data parts and errors. */
async function read(res: Response) {
  const raw = await res.text();
  const events = raw
    .split("\n")
    .filter((l) => l.startsWith("data: ") && !l.includes("[DONE]"))
    .map((l) => JSON.parse(l.slice(6)) as Record<string, unknown>);
  return {
    text: events.filter((e) => e.type === "text-delta").map((e) => e.delta).join(""),
    data: events.filter((e) => String(e.type).startsWith("data-")),
    events,
  };
}

beforeEach(() => {
  resetRateLimits();
  vi.unstubAllEnvs();
  vi.stubEnv("E2E_MOCK_AI", "1");
  vi.stubEnv("GROQ_API_KEY", "");
  vi.stubEnv("OPENROUTER_API_KEY", "");
});

describe("POST /api/confess (deterministic mode)", () => {
  it("streams the engine's answer to the drain question", async () => {
    const res = await post({ messages: [user("What's draining me this month?")], snapshot: snapshot() });
    expect(res.status).toBe(200);
    const out = await read(res);
    expect(out.text).toContain("$50.96 / month");
    expect(out.data.some((d) => d.type === "data-navigate")).toBe(true);
  });

  it("returns a proposal, never a write, for 'I just bought'", async () => {
    const res = await post({ messages: [user("I subscribed to Hulu for 8.99 a month")], snapshot: snapshot() });
    const out = await read(res);
    const proposal = out.data.find((d) => d.type === "data-proposal") as { data: { op: { type: string } } };
    expect(proposal.data.op.type).toBe("possession.create");
  });

  it("refuses entirely when the Confessor is switched off", async () => {
    const s = snapshot();
    s.house.settings.aiPrivacy.enabled = false;
    const out = await read(await post({ messages: [user("What's draining me?")], snapshot: s }));
    expect(out.text).toContain("switched off");
    expect(out.text).not.toContain("$");
  });

  it("respects hidden categories", async () => {
    const s = snapshot();
    s.house.settings.aiPrivacy.categories = ["wards"];
    const out = await read(await post({ messages: [user("What's draining me?")], snapshot: s }));
    expect(out.text).toContain("closed to me");
  });

  it("falls back to the deterministic answer when no provider keys exist, even outside mock mode", async () => {
    vi.stubEnv("E2E_MOCK_AI", "");
    const out = await read(await post({ messages: [user("Which wards are weakening?")], snapshot: snapshot() }));
    expect(out.text).toContain("Warranty expires in 18 days.");
  });

  it("rejects malformed, oversized and empty requests", async () => {
    expect((await post({ nope: 1 })).status).toBe(400);
    expect((await post({ messages: [user("   ")], snapshot: snapshot() })).status).toBe(400);
    expect((await post({ messages: [user("hi")], snapshot: { house: {} } })).status).toBe(400);
    const big = snapshot();
    big.activity = Array.from({ length: 6000 }, (_, i) => ({ id: `a${i}`, houseId: big.house.id, at: NOW.toISOString(), kind: "x", text: "y".repeat(100) }));
    expect((await post({ messages: [user("hi")], snapshot: big })).status).toBe(413);
  });

  it("keeps answering with the deterministic Confessor once the rate limit is hit, without calling a model", async () => {
    vi.stubEnv("E2E_MOCK_AI", "");
    vi.stubEnv("GROQ_API_KEY", "gsk_fake_never_used");
    vi.stubEnv("CONFESS_RATE_LIMIT", "0"); // every request is over the limit
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const res = await post({ messages: [user("House summary")], snapshot: snapshot() }, "7.7.7.7");
    const out = await read(res);
    expect(out.text).toContain("Vitality");
    expect(fetchSpy).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});

describe("forwardOrFail", () => {
  const streamOf = (chunks: UIMessageChunk[]) =>
    new ReadableStream<UIMessageChunk>({
      start(c) {
        chunks.forEach((x) => c.enqueue(x));
        c.close();
      },
    });
  const writer = () => {
    const written: UIMessageChunk[] = [];
    return { written, w: { write: (c: UIMessageChunk) => written.push(c), merge: () => {}, onError: undefined } as never };
  };

  it("reports failure when the provider errors before any content", async () => {
    const { written, w } = writer();
    const r = await forwardOrFail(streamOf([{ type: "start" }, { type: "error", errorText: "429 rate limited" }] as UIMessageChunk[]), w);
    expect(r).toEqual({ ok: false, reason: "429 rate limited" });
    expect(written).toHaveLength(0); // nothing leaked to the client, so a fallback can answer cleanly
  });

  it("forwards everything, including held start chunks, once content begins", async () => {
    const { written, w } = writer();
    const chunks = [{ type: "start" }, { type: "text-start", id: "1" }, { type: "text-delta", id: "1", delta: "hi" }, { type: "text-end", id: "1" }] as UIMessageChunk[];
    const r = await forwardOrFail(streamOf(chunks), w);
    expect(r).toEqual({ ok: true });
    expect(written.map((c) => c.type)).toEqual(["start", "text-start", "text-delta", "text-end"]);
  });

  it("passes through an error that happens after content started", async () => {
    const { written, w } = writer();
    const r = await forwardOrFail(streamOf([{ type: "text-delta", id: "1", delta: "hi" }, { type: "error", errorText: "late" }] as UIMessageChunk[]), w);
    expect(r).toEqual({ ok: true });
    expect(written.at(-1)).toMatchObject({ type: "error" });
  });

  it("treats an empty stream as a failure", async () => {
    const { w } = writer();
    expect(await forwardOrFail(streamOf([{ type: "start" }] as UIMessageChunk[]), w)).toMatchObject({ ok: false });
  });
});
