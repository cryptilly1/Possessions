import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetRateLimits } from "@/lib/server/rate-limit";
import {
  buildAuthUrl,
  exchangeCode,
  fetchMailbox,
  GMAIL_QUERY,
  GMAIL_SCOPE,
  GmailAuthError,
  GmailRateError,
  GmailRefusedError,
  googleConfig,
} from "@/lib/seance/gmail";

const cfg = { clientId: "cid.apps.example", clientSecret: "shh", redirectUri: "http://localhost:3000/api/seance/google/callback" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** A fake Gmail that records every URL it is asked for. */
function fakeGmail(messages: Record<string, unknown>[], opts: { listStatus?: number; getStatus?: number } = {}) {
  const calls: string[] = [];
  const fetchImpl = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push(url);
    expect((init?.headers as Record<string, string>)?.authorization).toBe("Bearer tok");
    if (url.includes("/messages?")) return opts.listStatus ? json({ error: { status: "UNAUTHENTICATED" } }, opts.listStatus) : json({ messages: messages.map((m) => ({ id: m.id })) });
    const id = url.split("/messages/")[1].split("?")[0];
    if (opts.getStatus) return json({ error: { errors: [{ reason: "rateLimitExceeded" }] } }, opts.getStatus);
    return json(messages.find((m) => m.id === id));
  });
  return { fetchImpl: fetchImpl as unknown as typeof fetch, calls };
}
const msg = (id: string, from: string, subject: string, snippet: string, ms = Date.UTC(2026, 10, 1)) => ({
  id,
  snippet,
  internalDate: String(ms),
  payload: { headers: [{ name: "From", value: from }, { name: "Subject", value: subject }, { name: "Date", value: "ignored" }] },
});

describe("Google configuration and the consent URL", () => {
  it("is absent unless all three values exist", () => {
    expect(googleConfig({})).toBeNull();
    expect(googleConfig({ GOOGLE_CLIENT_ID: "a", GOOGLE_CLIENT_SECRET: "b" })).toBeNull();
    expect(googleConfig({ GOOGLE_CLIENT_ID: " ", GOOGLE_CLIENT_SECRET: "b", GOOGLE_REDIRECT_URI: "c" })).toBeNull();
    expect(googleConfig({ GOOGLE_CLIENT_ID: "a", GOOGLE_CLIENT_SECRET: "b", GOOGLE_REDIRECT_URI: "c" })).toEqual({ clientId: "a", clientSecret: "b", redirectUri: "c" });
  });

  it("asks for read-only access and no offline token", () => {
    const u = new URL(buildAuthUrl(cfg, "state123"));
    expect(u.origin + u.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(u.searchParams.get("scope")).toBe(GMAIL_SCOPE);
    expect(GMAIL_SCOPE).toMatch(/gmail\.readonly$/);
    expect(u.searchParams.get("access_type")).toBe("online");
    expect(u.searchParams.get("state")).toBe("state123");
    expect(u.searchParams.get("redirect_uri")).toBe(cfg.redirectUri);
    expect(u.toString()).not.toContain("shh"); // the secret never goes in a URL
  });
});

describe("exchangeCode", () => {
  it("returns a short-lived token", async () => {
    const f = vi.fn(async () => json({ access_token: "tok", expires_in: 3599, scope: GMAIL_SCOPE })) as unknown as typeof fetch;
    expect(await exchangeCode(cfg, "code", f)).toEqual({ accessToken: "tok", expiresIn: 3300 }); // capped under an hour
  });
  it("refuses a token without the read-only scope", async () => {
    const f = vi.fn(async () => json({ access_token: "tok", scope: "https://www.googleapis.com/auth/userinfo.email" })) as unknown as typeof fetch;
    await expect(exchangeCode(cfg, "code", f)).rejects.toBeInstanceOf(GmailAuthError);
  });
  it("fails clearly when Google rejects the code", async () => {
    const f = vi.fn(async () => json({ error: "invalid_grant" }, 400)) as unknown as typeof fetch;
    await expect(exchangeCode(cfg, "code", f)).rejects.toThrow(/did not accept/);
  });
});

describe("fetchMailbox reads the minimum", () => {
  it("fetches metadata only, never message bodies, and only bill-shaped mail", async () => {
    const g = fakeGmail([msg("aaaaaa1", "Hulu <b@hulu.com>", "Receipt", "Total $17.99"), msg("bbbbbb2", "Acme <a@acme.com>", "Invoice", "Due")]);
    const out = await fetchMailbox("tok", { fetchImpl: g.fetchImpl });
    expect(out).toHaveLength(2);
    expect(g.calls[0]).toContain(encodeURIComponent(GMAIL_QUERY));
    for (const url of g.calls.slice(1)) {
      expect(url).toContain("format=metadata");
      expect(url).not.toMatch(/format=(full|raw)/);
    }
    // Every request stays inside Gmail.
    expect(g.calls.every((u) => u.startsWith("https://gmail.googleapis.com/"))).toBe(true);
  });

  it("maps fields, trusts Gmail's timestamp, and cleans hostile text", async () => {
    const g = fakeGmail([msg("aaaaaa1", "Evil\n\u0000 <b@x.com>", "Hi\u0007 " + "x".repeat(900), "snippet\n\nwith  gaps", Date.UTC(2026, 9, 5, 10))]);
    const [m] = await fetchMailbox("tok", { fetchImpl: g.fetchImpl });
    expect(m.date).toBe("2026-10-05T10:00:00.000Z");
    expect(m.from).not.toMatch(/[\n\u0000]/);
    expect(m.subject.length).toBeLessThanOrEqual(300);
    expect(m.snippet).toBe("snippet with gaps");
  });

  it("ignores ids that are not plain Gmail ids, so a hostile response cannot steer a request", async () => {
    const g = fakeGmail([msg("../../etc/passwd", "a <a@a.com>", "s", "s"), msg("goodid123", "a <a@a.com>", "s", "s")]);
    const out = await fetchMailbox("tok", { fetchImpl: g.fetchImpl });
    expect(out.map((m) => m.id)).toEqual(["goodid123"]);
    expect(g.calls.some((u) => u.includes(".."))).toBe(false);
  });

  it("bounds how many messages it asks for", async () => {
    const g = fakeGmail([]);
    await fetchMailbox("tok", { fetchImpl: g.fetchImpl, max: 99999 });
    expect(g.calls[0]).toContain("maxResults=150");
  });

  it("maps failures to clear errors", async () => {
    await expect(fetchMailbox("tok", { fetchImpl: fakeGmail([], { listStatus: 401 }).fetchImpl })).rejects.toBeInstanceOf(GmailAuthError);
    await expect(fetchMailbox("tok", { fetchImpl: fakeGmail([msg("aaaaaa1", "a <a@a.com>", "s", "s")], { getStatus: 403 }).fetchImpl })).rejects.toBeInstanceOf(GmailRateError);
  });

  it("reports a 403 as refused with the reason, not as an expired token", async () => {
    const f = vi.fn(async (u: RequestInfo | URL) =>
      String(u).includes("/messages?")
        ? json({ messages: [{ id: "aaaaaa1" }] })
        : json({ error: { status: "PERMISSION_DENIED", errors: [{ reason: "accessNotConfigured" }] } }, 403),
    ) as unknown as typeof fetch;
    const err = await fetchMailbox("tok", { fetchImpl: f }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(GmailRefusedError);
    expect(err).not.toBeInstanceOf(GmailAuthError);
    expect((err as Error).message).toMatch(/Gmail API is not enabled/);
  });
});

describe("the routes", () => {
  const post = async (path: string, init: RequestInit & { cookie?: string } = {}) => {
    vi.resetModules();
    const [route, query] = path.split("?");
    const mod = await import(`@/app/api/seance/${route}/route`);
    const { cookie, ...rest } = init;
    const req = new Request(`http://localhost:3000/api/seance/${route}${query ? `?${query}` : ""}`, { ...rest, headers: { "x-forwarded-for": "4.4.4.4", ...(cookie ? { cookie } : {}) } });
    return { res: await (rest.method === "POST" ? mod.POST(req) : mod.GET(req)) as Response };
  };
  const setCookies = (res: Response) => res.headers.getSetCookie();

  beforeEach(() => {
    resetRateLimits();
    vi.stubEnv("NEXT_PUBLIC_APP_MODE", "local");
    vi.stubEnv("GOOGLE_CLIENT_ID", cfg.clientId);
    vi.stubEnv("GOOGLE_CLIENT_SECRET", cfg.clientSecret);
    vi.stubEnv("GOOGLE_REDIRECT_URI", cfg.redirectUri);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("none of them exist in the demo", async () => {
    vi.stubEnv("NEXT_PUBLIC_APP_MODE", "judge");
    for (const [p, method] of [["google/start", "GET"], ["google/callback", "GET"], ["scan", "POST"]] as const) {
      expect((await post(p, { method })).res.status, p).toBe(404);
    }
  });

  it("start: sends the user to Google with a fresh anti-forgery state held in an httpOnly cookie", async () => {
    const { res } = await post("google/start", { method: "GET" });
    expect(res.status).toBe(307);
    const loc = new URL(res.headers.get("location")!);
    expect(loc.host).toBe("accounts.google.com");
    const state = loc.searchParams.get("state")!;
    const cookie = setCookies(res).find((c) => c.startsWith("seance_state="))!;
    expect(cookie).toContain(state);
    expect(cookie.toLowerCase()).toContain("httponly");
    expect(cookie.toLowerCase()).toContain("samesite=lax");
  });

  it("start: says so when Google is not configured", async () => {
    vi.stubEnv("GOOGLE_CLIENT_ID", "");
    const { res } = await post("google/start", { method: "GET" });
    expect(res.headers.get("location")).toContain("/seance?error=not_configured");
  });

  it("callback: rejects a forged or missing state and stores no token", async () => {
    vi.stubGlobal("fetch", vi.fn());
    for (const [qs, cookie] of [
      ["code=abc&state=forged", "seance_state=real"],
      ["code=abc&state=real", undefined],
      ["code=abc", "seance_state=real"],
    ] as const) {
      const { res } = await post(`google/callback?${qs}`, { method: "GET", cookie });
      expect(res.headers.get("location"), qs).toContain("error=state");
      expect(setCookies(res).some((c) => c.startsWith("seance_token=") && !c.includes("Max-Age=0"))).toBe(false);
    }
    expect(fetch).not.toHaveBeenCalled(); // a forged request never reaches Google
  });

  it("callback: a user who declines is told, not errored", async () => {
    const { res } = await post("google/callback?error=access_denied", { method: "GET" });
    expect(res.headers.get("location")).toContain("error=denied");
  });

  it("callback: exchanges the code and puts the token in an httpOnly cookie, never in the URL", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ access_token: "secret-token", expires_in: 3000, scope: GMAIL_SCOPE })));
    const { res } = await post("google/callback?code=abc&state=real", { method: "GET", cookie: "seance_state=real" });
    expect(res.headers.get("location")).toContain("/seance?connected=1");
    expect(res.headers.get("location")).not.toContain("secret-token");
    const tok = setCookies(res).find((c) => c.startsWith("seance_token="))!;
    expect(tok).toContain("secret-token");
    expect(tok.toLowerCase()).toContain("httponly");
    expect(tok).toContain("Max-Age=3000");
    expect(setCookies(res).find((c) => c.startsWith("seance_state="))).toContain("Max-Age=0"); // the one-time state is spent
  });

  it("callback: a failed exchange is reported without setting a token", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ error: "invalid_grant" }, 400)));
    const { res } = await post("google/callback?code=abc&state=real", { method: "GET", cookie: "seance_state=real" });
    expect(res.headers.get("location")).toContain("error=exchange");
    expect(setCookies(res).some((c) => c.startsWith("seance_token=") && c.includes("secret"))).toBe(false);
  });

  it("scan: needs a connection", async () => {
    const { res } = await post("scan", { method: "POST" });
    expect(res.status).toBe(401);
    expect((await res.json()).error).toBe("not_connected");
  });

  it("scan: returns candidates, and talks only to Google", async () => {
    const hosts: string[] = [];
    const g = fakeGmail([
      msg("aaaaaa1", "Hulu <b@hulu.com>", "Your Hulu receipt", "Thanks for your payment. Total $17.99 billed monthly.", Date.UTC(2026, 10, 1)),
      msg("bbbbbb2", "Hulu <b@hulu.com>", "Your Hulu receipt", "Thanks for your payment. Total $17.99 billed monthly.", Date.UTC(2026, 9, 1)),
    ]);
    vi.stubGlobal("fetch", vi.fn(async (u: RequestInfo | URL, i?: RequestInit) => (hosts.push(new URL(String(u)).host), g.fetchImpl(u, i))));
    const { res } = await post("scan", { method: "POST", cookie: "seance_token=tok" });
    const body = await res.json();
    expect(body.scanned).toBe(2);
    expect(body.candidates[0]).toMatchObject({ vendor: "Hulu", cycle: "monthly", amountMinor: 1799 });
    expect(new Set(hosts)).toEqual(new Set(["gmail.googleapis.com"]));
    expect(JSON.stringify(body)).not.toContain("tok"); // the token never comes back to the browser
  });

  it("scan: an expired token clears the cookie and says to reconnect", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({}, 401)));
    const { res } = await post("scan", { method: "POST", cookie: "seance_token=tok" });
    expect(res.status).toBe(401);
    expect((await res.json()).error).toBe("expired");
    expect(setCookies(res).find((c) => c.startsWith("seance_token="))).toContain("Max-Age=0");
  });

  it("scan: a refused request keeps the connection and says why", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ error: { status: "PERMISSION_DENIED", errors: [{ reason: "accessNotConfigured" }] } }, 403)));
    const { res } = await post("scan", { method: "POST", cookie: "seance_token=tok" });
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error).toBe("refused");
    expect(body.message).toMatch(/Gmail API is not enabled/);
    expect(setCookies(res).some((c) => c.startsWith("seance_token=") && c.includes("Max-Age=0"))).toBe(false);
  });

  it("scan: is rate limited", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ messages: [] })));
    vi.resetModules();
    const mod = await import("@/app/api/seance/scan/route");
    const call = () => mod.POST(new Request("http://localhost/api/seance/scan", { method: "POST", headers: { cookie: "seance_token=tok", "x-forwarded-for": "9.9.9.9" } }));
    for (let i = 0; i < 10; i++) expect((await call()).status).toBe(200);
    expect((await call()).status).toBe(429);
  });

  it("disconnect: revokes the token at Google and clears the cookie", async () => {
    const f = vi.fn<typeof fetch>(async () => json({}));
    vi.stubGlobal("fetch", f);
    const { res } = await post("disconnect", { method: "POST", cookie: "seance_token=tok" });
    expect(f.mock.calls[0][0]).toBe("https://oauth2.googleapis.com/revoke");
    expect(setCookies(res).find((c) => c.startsWith("seance_token="))).toContain("Max-Age=0");
  });
});
