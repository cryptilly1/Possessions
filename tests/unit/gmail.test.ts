import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resetRateLimits } from "@/lib/server/rate-limit";
import {
  buildAuthUrl,
  exchangeCode,
  fetchMailbox,
  GMAIL_QUERY,
  GMAIL_SCOPE,
  fetchProfileEmail,
  GmailAuthError,
  GmailRateError,
  GmailRefusedError,
  googleConfig,
  MAX_PDF_BYTES,
  pdfAttachmentOf,
  readPdfText,
} from "@/lib/seance/gmail";
import { accountIdFor, encodeAccount } from "@/lib/seance/accounts";

/** The cookie a connected mailbox would send. */
const acct = (email: string, token = "tok") => `seance_acct_${accountIdFor(email)}=${encodeURIComponent(encodeAccount({ email, token }))}`;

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

/** A real, minimal PDF with the given lines of text. */
function makePdf(lines: string[]): Uint8Array {
  const stream = `BT /F1 12 Tf 72 720 Td ${lines.map((l, i) => `${i ? "0 -16 Td " : ""}(${l.replace(/[()\\]/g, "")}) Tj`).join(" ")} ET`;
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  objs.forEach((o, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n `).join("\n")}\ntrailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new TextEncoder().encode(pdf);
}

interface InboxItem {
  id: string;
  message: Record<string, unknown>;
  /** The attachment this message carries, if any, and its bytes. */
  attachment?: { id: string; mimeType?: string; bytes: Uint8Array };
}
const withAttachment = (id: string, subject: string, snippet: string, att?: InboxItem["attachment"]): InboxItem => ({
  id,
  message: {
    id,
    snippet,
    internalDate: String(Date.UTC(2026, 10, 1)),
    payload: {
      headers: [{ name: "From", value: "Acme <billing@acme.com>" }, { name: "Subject", value: subject }],
      parts: [
        { mimeType: "text/plain", body: { size: 40 } },
        ...(att ? [{ mimeType: att.mimeType ?? "application/pdf", filename: "receipt.pdf", body: { attachmentId: att.id, size: att.bytes.length } }] : []),
      ],
    },
  },
  attachment: att,
});

/** A fake inbox that serves messages, and attachments when they are asked for. Records every URL. */
function fakeInbox(items: InboxItem[], opts: { attachmentStatus?: number } = {}) {
  const calls: string[] = [];
  const base = "https://gmail.googleapis.com/gmail/v1/users/me/messages";
  const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input);
    calls.push(url);
    if (url.startsWith(`${base}?`)) return json({ messages: items.map((i) => ({ id: i.id })) });
    const att = url.match(/\/messages\/([^/?]+)\/attachments\/([^/?]+)/);
    if (att) {
      if (opts.attachmentStatus) return json({ error: { status: "X", errors: [{ reason: opts.attachmentStatus === 429 ? "rateLimitExceeded" : "" }] } }, opts.attachmentStatus);
      const item = items.find((i) => i.id === att[1]);
      return json({ data: Buffer.from(item!.attachment!.bytes).toString("base64url"), size: item!.attachment!.bytes.length });
    }
    const id = url.slice(`${base}/`.length).split("?")[0];
    return json(items.find((i) => i.id === id)!.message);
  });
  return { fetchImpl: fetchImpl as unknown as typeof fetch, calls };
}

describe("message body text", () => {
  const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64url");
  const withParts = (id: string, subject: string, parts: Record<string, unknown>[]) => ({
    id,
    snippet: "Thanks for your payment.",
    internalDate: String(Date.UTC(2026, 10, 1)),
    payload: { headers: [{ name: "From", value: "Acme <billing@acme.com>" }, { name: "Subject", value: subject }], parts },
  });

  it("reads a plain-text body, for the price and cycle", async () => {
    const g = fakeGmail([withParts("aaaaaa1", "Your receipt", [{ mimeType: "text/plain", body: { size: 30, data: b64("Total $21.50 billed monthly.") } }])]);
    const [m] = await fetchMailbox("tok", { fetchImpl: g.fetchImpl });
    expect(m.bodyText).toBe("Total $21.50 billed monthly.");
  });

  it("turns an HTML body into text, without its scripts or markup", async () => {
    const html = "<html><head><style>p{}</style></head><body><p>Total</p><table><tr><td>&#36;21.50</td></tr></table><script>EVIL()</script></body></html>";
    const g = fakeGmail([withParts("aaaaaa1", "Your receipt", [{ mimeType: "text/html", body: { size: 200, data: b64(html) } }])]);
    const [m] = await fetchMailbox("tok", { fetchImpl: g.fetchImpl });
    expect(m.bodyText).toContain("Total $21.50");
    expect(m.bodyText).not.toMatch(/EVIL|<|p\{\}/);
  });

  it("a body part that is an attachment is not read as the body", async () => {
    const g = fakeGmail([withParts("aaaaaa1", "Your receipt", [{ mimeType: "text/plain", filename: "notes.txt", body: { attachmentId: "ATT_T", size: 9, data: b64("Total $99.00") } }])]);
    const [m] = await fetchMailbox("tok", { fetchImpl: g.fetchImpl });
    expect(m.bodyText).toBeUndefined();
  });

  it("a very large body is skipped rather than read", async () => {
    const g = fakeGmail([withParts("aaaaaa1", "Your receipt", [{ mimeType: "text/plain", body: { size: 400_000, data: "A".repeat(400_000) } }])]);
    const [m] = await fetchMailbox("tok", { fetchImpl: g.fetchImpl });
    expect(m.bodyText).toBeUndefined();
  });

  it("the body is read with the message and carries no raw bytes into the output", async () => {
    const g = fakeGmail([withParts("aaaaaa1", "Your receipt", [{ mimeType: "text/plain", body: { size: 30, data: b64("BODY-MARKER Total $21.50") } }])]);
    const [m] = await fetchMailbox("tok", { fetchImpl: g.fetchImpl });
    expect(m.bodyText).toContain("BODY-MARKER");
    expect(JSON.stringify(m)).not.toContain("data");
  });
});

describe("PDF attachments on bills", () => {
  it("reads a real PDF's text, and passes it on with the message", async () => {
    const pdf = makePdf(["Acme receipt", "Basic plan $5.00", "Total $6.50"]);
    const inbox = fakeInbox([withAttachment("aaaaaa1", "Your Acme receipt", "Thanks for your payment.", { id: "ATT_1", bytes: pdf })]);
    const [m] = await fetchMailbox("tok", { fetchImpl: inbox.fetchImpl });
    expect(m.attachmentText).toContain("Total $6.50");
    expect(inbox.calls.some((u) => u.includes("/messages/aaaaaa1/attachments/ATT_1"))).toBe(true);
  });

  it("only downloads PDFs: other attachments are never requested", async () => {
    const inbox = fakeInbox([withAttachment("aaaaaa1", "Your receipt", "Thanks for your payment.", { id: "ATT_IMG", mimeType: "image/png", bytes: new Uint8Array([1, 2]) })]);
    const [m] = await fetchMailbox("tok", { fetchImpl: inbox.fetchImpl, readPdf: async () => "x" });
    expect(m.attachmentText).toBeUndefined();
    expect(inbox.calls.some((u) => u.includes("/attachments/"))).toBe(false);
  });

  it("a message without an attachment makes no attachment request", async () => {
    const inbox = fakeInbox([withAttachment("aaaaaa1", "Your receipt", "Thanks for your payment.")]);
    await fetchMailbox("tok", { fetchImpl: inbox.fetchImpl });
    expect(inbox.calls.some((u) => u.includes("/attachments/"))).toBe(false);
  });

  it("a file that is not really a PDF is ignored, and the message is still kept", async () => {
    const inbox = fakeInbox([withAttachment("aaaaaa1", "Your receipt", "Total $9.00", { id: "ATT_1", bytes: new TextEncoder().encode("hello, not a pdf") })]);
    const out = await fetchMailbox("tok", { fetchImpl: inbox.fetchImpl, readPdf: async () => "should not be read" });
    expect(out).toHaveLength(1);
    expect(out[0].attachmentText).toBeUndefined();
  });

  it("a PDF that cannot be read keeps its message without text", async () => {
    const inbox = fakeInbox([withAttachment("aaaaaa1", "Your receipt", "Total $9.00", { id: "ATT_1", bytes: new TextEncoder().encode("%PDF-1.4 broken") })]);
    const out = await fetchMailbox("tok", { fetchImpl: inbox.fetchImpl, readPdf: async () => { throw new Error("damaged"); } });
    expect(out).toHaveLength(1);
    expect(out[0].attachmentText).toBeUndefined();
  });

  it("a rate-limited attachment costs only that PDF, not the mailbox", async () => {
    const inbox = fakeInbox([withAttachment("aaaaaa1", "Your receipt", "Total $9.00", { id: "ATT_1", bytes: makePdf(["Total $9.00"]) })], { attachmentStatus: 429 });
    const out = await fetchMailbox("tok", { fetchImpl: inbox.fetchImpl });
    expect(out).toHaveLength(1);
    expect(out[0].attachmentText).toBeUndefined();
  });

  it("an expired token while fetching an attachment still stops the scan", async () => {
    const inbox = fakeInbox([withAttachment("aaaaaa1", "Your receipt", "Total $9.00", { id: "ATT_1", bytes: makePdf(["Total $9.00"]) })], { attachmentStatus: 401 });
    await expect(fetchMailbox("tok", { fetchImpl: inbox.fetchImpl })).rejects.toBeInstanceOf(GmailAuthError);
  });

  it("downloads at most 25 PDFs per mailbox, however many bills there are", async () => {
    const items = Array.from({ length: 30 }, (_, i) => withAttachment(`aaaaa${String(i).padStart(2, "0")}`, "Your receipt", "Thanks for your payment.", { id: `ATT${i}`, bytes: makePdf(["Total $1.00"]) }));
    const inbox = fakeInbox(items);
    const out = await fetchMailbox("tok", { fetchImpl: inbox.fetchImpl, max: 150, readPdf: async () => "Total $1.00" });
    expect(out).toHaveLength(30);
    expect(inbox.calls.filter((u) => u.includes("/attachments/"))).toHaveLength(25);
  });

  it("finds the PDF in nested parts, and skips ids Gmail should not be steered by", () => {
    const nested = { mimeType: "multipart/mixed", parts: [{ mimeType: "multipart/alternative", parts: [{ mimeType: "text/plain", body: { size: 3 } }] }, { mimeType: "application/pdf", body: { attachmentId: "ATT_OK_1" } }] };
    expect(pdfAttachmentOf(nested)).toEqual({ attachmentId: "ATT_OK_1" });
    expect(pdfAttachmentOf({ mimeType: "application/pdf", body: { attachmentId: "../../etc" } })).toBeNull();
    expect(pdfAttachmentOf({ mimeType: "application/pdf", body: { attachmentId: "ATT_OK_1", size: MAX_PDF_BYTES + 1 } })).toBeNull();
    expect(pdfAttachmentOf({ mimeType: "application/pdf", body: { attachmentId: "ATT_OK_1", size: MAX_PDF_BYTES } })).toEqual({ attachmentId: "ATT_OK_1" });
  });

  it("the PDF reader returns its text, plain and capped", async () => {
    expect(await readPdfText(makePdf(["Receipt for Acme", "Total $17.99"]))).toContain("Total $17.99");
  });
});

describe("fetchProfileEmail", () => {
  const give = (body: unknown, status = 200) => vi.fn(async () => json(body, status)) as unknown as typeof fetch;
  it("returns the mailbox address, lower-cased, from Gmail itself", async () => {
    const f = vi.fn(async (u: RequestInfo | URL) => (expect(String(u)).toBe("https://gmail.googleapis.com/gmail/v1/users/me/profile"), json({ emailAddress: "Me@Example.COM" }))) as unknown as typeof fetch;
    expect(await fetchProfileEmail("tok", f)).toBe("me@example.com");
  });
  it("returns null when Google will not say, or the value is not an address", async () => {
    expect(await fetchProfileEmail("tok", give({}, 403))).toBeNull();
    expect(await fetchProfileEmail("tok", give({ emailAddress: "not an address" }))).toBeNull();
    expect(await fetchProfileEmail("tok", give({ emailAddress: `${"a".repeat(130)}@example.com` }))).toBeNull();
    expect(await fetchProfileEmail("tok", vi.fn(async () => { throw new Error("offline"); }) as unknown as typeof fetch)).toBeNull();
  });
});

describe("fetchMailbox reads the minimum", () => {
  it("asks for headers, snippet, attachment info and body text, never raw messages, and only bill-shaped mail", async () => {
    const g = fakeGmail([msg("aaaaaa1", "Hulu <b@hulu.com>", "Receipt", "Total $17.99"), msg("bbbbbb2", "Acme <a@acme.com>", "Invoice", "Due")]);
    const out = await fetchMailbox("tok", { fetchImpl: g.fetchImpl });
    expect(out).toHaveLength(2);
    expect(g.calls[0]).toContain(encodeURIComponent(GMAIL_QUERY));
    for (const url of g.calls.slice(1)) {
      const fields = decodeURIComponent(new URL(url).searchParams.get("fields") ?? "");
      expect(url).toContain("format=full");
      expect(url).not.toMatch(/format=raw/);
      expect(fields).toContain("attachmentId");
      expect(fields).toContain("data"); // inline body text of text parts, and only that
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
    for (const [p, method] of [["google/start", "GET"], ["google/callback", "GET"], ["scan", "POST"], ["accounts", "GET"]] as const) {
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

  const googleStub = (email: string | null = "me@example.com") =>
    vi.fn(async (u: RequestInfo | URL) =>
      String(u).includes("/profile") ? (email ? json({ emailAddress: email }) : json({}, 403)) : json({ access_token: "secret-token", expires_in: 3000, scope: GMAIL_SCOPE }),
    );

  it("callback: exchanges the code and puts the token in an httpOnly cookie for that mailbox, never in the URL", async () => {
    vi.stubGlobal("fetch", googleStub("Me@Example.com"));
    const { res } = await post("google/callback?code=abc&state=real", { method: "GET", cookie: "seance_state=real" });
    expect(res.headers.get("location")).toContain("/seance?connected=1");
    expect(res.headers.get("location")).not.toContain("secret-token");
    const tok = setCookies(res).find((c) => c.startsWith(`seance_acct_${accountIdFor("me@example.com")}=`))!;
    expect(decodeURIComponent(tok)).toContain("secret-token");
    expect(decodeURIComponent(tok)).toContain("me@example.com"); // the address is kept so mailboxes can be told apart
    expect(tok.toLowerCase()).toContain("httponly");
    expect(tok).toContain("Max-Age=3000");
    expect(setCookies(res).find((c) => c.startsWith("seance_state="))).toContain("Max-Age=0"); // the one-time state is spent
    expect(setCookies(res).find((c) => c.startsWith("seance_token="))).toContain("Max-Age=0"); // the old single-mailbox cookie is retired
  });

  it("callback: a mailbox whose address Google will not give is still kept", async () => {
    vi.stubGlobal("fetch", googleStub(null));
    const { res } = await post("google/callback?code=abc&state=real", { method: "GET", cookie: "seance_state=real" });
    expect(res.headers.get("location")).toContain("/seance?connected=1");
    expect(setCookies(res).some((c) => c.startsWith("seance_acct_") && decodeURIComponent(c).includes("Gmail account"))).toBe(true);
  });

  it("callback: a fourth mailbox is refused, but connecting one that is already connected replaces it", async () => {
    vi.stubGlobal("fetch", googleStub("d@example.com"));
    const three = ["a@example.com", "b@example.com", "c@example.com"].map((e) => acct(e)).join("; ");
    const { res: fourth } = await post("google/callback?code=abc&state=real", { method: "GET", cookie: `seance_state=real; ${three}` });
    expect(fourth.headers.get("location")).toContain("error=limit");
    expect(setCookies(fourth).some((c) => c.startsWith("seance_acct_") && !c.includes("Max-Age=0"))).toBe(false);

    vi.stubGlobal("fetch", googleStub("b@example.com"));
    const { res: again } = await post("google/callback?code=abc&state=real", { method: "GET", cookie: `seance_state=real; ${three}` });
    expect(again.headers.get("location")).toContain("/seance?connected=1");
  });

  it("callback: a failed exchange is reported without setting a token", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ error: "invalid_grant" }, 400)));
    const { res } = await post("google/callback?code=abc&state=real", { method: "GET", cookie: "seance_state=real" });
    expect(res.headers.get("location")).toContain("error=exchange");
    expect(setCookies(res).some((c) => c.startsWith("seance_acct_") && !c.includes("Max-Age=0"))).toBe(false);
  });

  it("accounts: lists the connected mailboxes by address, never a token", async () => {
    const { res } = await post("accounts", { method: "GET", cookie: `${acct("a@example.com", "secret-a")}; ${acct("b@example.com", "secret-b")}` });
    const body = await res.json();
    expect(body.accounts.map((a: { email: string }) => a.email).sort()).toEqual(["a@example.com", "b@example.com"]);
    expect(body.max).toBe(3);
    expect(JSON.stringify(body)).not.toContain("secret");
  });

  it("accounts: ignores a cookie that is not one of ours", async () => {
    const { res } = await post("accounts", { method: "GET", cookie: "seance_acct_zz=garbage; seance_acct_abcdef012345=%7Bnot-json" });
    expect((await res.json()).accounts).toEqual([]);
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
    const { res } = await post("scan", { method: "POST", cookie: acct("me@example.com") });
    const body = await res.json();
    expect(body.scanned).toBe(2);
    expect(body.candidates[0]).toMatchObject({ vendor: "Hulu", cycle: "monthly", amountMinor: 1799, mailboxes: ["me@example.com"] });
    expect(body.accounts).toMatchObject([{ email: "me@example.com", status: "ok", scanned: 2 }]);
    expect(new Set(hosts)).toEqual(new Set(["gmail.googleapis.com"]));
    expect(JSON.stringify(body)).not.toContain('"tok"'); // the token never comes back to the browser
  });

  it("scan: an expired token clears that mailbox's cookie and says to reconnect", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({}, 401)));
    const { res } = await post("scan", { method: "POST", cookie: acct("me@example.com") });
    expect(res.status).toBe(401);
    expect((await res.json()).error).toBe("expired");
    expect(setCookies(res).find((c) => c.startsWith(`seance_acct_${accountIdFor("me@example.com")}=`))).toContain("Max-Age=0");
  });

  it("scan: reads every connected mailbox together, and one expiring does not lose the other", async () => {
    const g = fakeGmail([
      msg("aaaaaa1", "Hulu <b@hulu.com>", "Your Hulu receipt", "Thanks for your payment. Total $17.99 billed monthly.", Date.UTC(2026, 10, 1)),
      msg("bbbbbb2", "Hulu <b@hulu.com>", "Your Hulu receipt", "Thanks for your payment. Total $17.99 billed monthly.", Date.UTC(2026, 9, 1)),
    ]);
    vi.stubGlobal(
      "fetch",
      vi.fn(async (u: RequestInfo | URL, i?: RequestInit) => ((i?.headers as Record<string, string>)?.authorization === "Bearer stale" ? json({}, 401) : g.fetchImpl(u, i))),
    );
    const cookie = `${acct("good@example.com", "tok")}; ${acct("old@example.com", "stale")}`;
    const { res } = await post("scan", { method: "POST", cookie });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.candidates[0]).toMatchObject({ vendor: "Hulu", mailboxes: ["good@example.com"] });
    expect(body.accounts.find((a: { email: string }) => a.email === "old@example.com")).toMatchObject({ status: "expired" });
    expect(body.accounts.find((a: { email: string }) => a.email === "good@example.com")).toMatchObject({ status: "ok" });
    expect(setCookies(res).find((c) => c.startsWith(`seance_acct_${accountIdFor("old@example.com")}=`))).toContain("Max-Age=0");
    expect(setCookies(res).some((c) => c.startsWith(`seance_acct_${accountIdFor("good@example.com")}=`))).toBe(false); // the good one is untouched
  });

  it("scan: the same receipt in two mailboxes counts once", async () => {
    const one = msg("aaaaaa1", "Hulu <b@hulu.com>", "Your Hulu receipt #INV-2001", "Thanks for your payment. Total $17.99.", Date.UTC(2026, 10, 1));
    const g = fakeGmail([one]);
    vi.stubGlobal("fetch", vi.fn(async (u: RequestInfo | URL, i?: RequestInit) => g.fetchImpl(u, i)));
    const { res } = await post("scan", { method: "POST", cookie: `${acct("a@example.com")}; ${acct("b@example.com")}` });
    const body = await res.json();
    expect(body.scanned).toBe(2); // two mailboxes were read
    expect(body.candidates).toHaveLength(1);
    expect(body.candidates[0].count).toBe(1); // but it is one payment
  });

  it("scan: a refused request keeps the connection and says why", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ error: { status: "PERMISSION_DENIED", errors: [{ reason: "accessNotConfigured" }] } }, 403)));
    const { res } = await post("scan", { method: "POST", cookie: acct("me@example.com") });
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error).toBe("refused");
    expect(body.message).toMatch(/Gmail API is not enabled/);
    expect(setCookies(res).some((c) => c.startsWith("seance_acct_") && c.includes("Max-Age=0"))).toBe(false);
  });

  it("scan: is rate limited", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ messages: [] })));
    vi.resetModules();
    const mod = await import("@/app/api/seance/scan/route");
    const call = () => mod.POST(new Request("http://localhost/api/seance/scan", { method: "POST", headers: { cookie: acct("me@example.com"), "x-forwarded-for": "9.9.9.9" } }));
    for (let i = 0; i < 10; i++) expect((await call()).status).toBe(200);
    expect((await call()).status).toBe(429);
  });

  it("disconnect: revokes every token at Google and clears every mailbox cookie", async () => {
    const f = vi.fn<typeof fetch>(async () => json({}));
    vi.stubGlobal("fetch", f);
    const { res } = await post("disconnect", { method: "POST", cookie: `${acct("a@example.com")}; ${acct("b@example.com")}` });
    expect(f.mock.calls.map((c) => c[0])).toEqual(["https://oauth2.googleapis.com/revoke", "https://oauth2.googleapis.com/revoke"]);
    for (const e of ["a@example.com", "b@example.com"]) expect(setCookies(res).find((c) => c.startsWith(`seance_acct_${accountIdFor(e)}=`))).toContain("Max-Age=0");
  });

  it("disconnect: with an id it forgets that mailbox only", async () => {
    const f = vi.fn<typeof fetch>(async () => json({}));
    vi.stubGlobal("fetch", f);
    const { res } = await post("disconnect", { method: "POST", cookie: `${acct("a@example.com", "tok-a")}; ${acct("b@example.com", "tok-b")}`, body: JSON.stringify({ id: accountIdFor("a@example.com") }) });
    expect(f).toHaveBeenCalledTimes(1);
    expect(String(f.mock.calls[0][1]?.body)).toContain("tok-a");
    expect(setCookies(res).find((c) => c.startsWith(`seance_acct_${accountIdFor("a@example.com")}=`))).toContain("Max-Age=0");
    expect(setCookies(res).some((c) => c.startsWith(`seance_acct_${accountIdFor("b@example.com")}=`))).toBe(false);
  });
});
