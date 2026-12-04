import { extractText, getDocumentProxy } from "unpdf";
import type { MailMessage } from "./classify";
import { tidy } from "./classify";

/**
 * Gmail access for the Séance. Read-only, and the token is never stored.
 *
 *  - scope: gmail.readonly (it cannot send, delete or modify anything)
 *  - we ask Gmail for sender, subject, date, its own short snippet, which attachments exist, and the text of the body.
 *    The body is read in memory for the price and cycle only. Nothing is stored or sent to a model.
 *  - a PDF attached to a bill is read on our server, for its text only (amounts, dates, receipt numbers). That text
 *    is used in memory during the scan and then dropped. Other attachments are never downloaded.
 *  - the access token lives in an httpOnly cookie for under an hour. There is no refresh token and no database row.
 */
export const GMAIL_SCOPE = "https://www.googleapis.com/auth/gmail.readonly";

/** Receipts are small. Anything bigger is not read. */
export const MAX_PDF_BYTES = 5 * 1024 * 1024;
/** Per mailbox, per scan. Keeps a scan inside its time limit. */
const MAX_PDFS_PER_MAILBOX = 25;
/** The part of a PDF that is kept for matching. Receipts put their totals near the top. */
const PDF_TEXT_CHARS = 4000;
/** The part of a message body that is kept for matching, and the largest body part that is read at all. */
const BODY_TEXT_CHARS = 8000;
const BODY_DATA_MAX = 300_000; // base64url characters, roughly 225 KB of text

/** Messages likely to be bills. A search narrows what we touch, so a mailbox is never swept wholesale. */
export const GMAIL_QUERY =
  'newer_than:1y (subject:(receipt OR invoice OR renew OR renewal OR renews OR subscription OR "payment received" OR "payment confirmation" OR trial OR billing OR "price change" OR cancelled OR canceled) OR from:(billing OR receipts OR invoice OR payments))';

export class GmailAuthError extends Error {}
/** Google refused the request with a 403. The token may still be valid, so the connection is kept. */
export class GmailRefusedError extends Error {}
export class GmailRateError extends Error {}
export class GmailError extends Error {}

export interface GoogleConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

export function googleConfig(env: Record<string, string | undefined> = process.env): GoogleConfig | null {
  const clientId = env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = env.GOOGLE_CLIENT_SECRET?.trim();
  const redirectUri = env.GOOGLE_REDIRECT_URI?.trim();
  return clientId && clientSecret && redirectUri ? { clientId, clientSecret, redirectUri } : null;
}

export function buildAuthUrl(cfg: GoogleConfig, state: string): string {
  const u = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  u.searchParams.set("client_id", cfg.clientId);
  u.searchParams.set("redirect_uri", cfg.redirectUri);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("scope", GMAIL_SCOPE);
  u.searchParams.set("state", state);
  u.searchParams.set("access_type", "online"); // no refresh token: we do not keep access
  u.searchParams.set("include_granted_scopes", "false");
  u.searchParams.set("prompt", "select_account");
  return u.toString();
}

type Fetch = typeof fetch;

export async function exchangeCode(cfg: GoogleConfig, code: string, fetchImpl: Fetch = fetch): Promise<{ accessToken: string; expiresIn: number }> {
  const res = await fetchImpl("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ code, client_id: cfg.clientId, client_secret: cfg.clientSecret, redirect_uri: cfg.redirectUri, grant_type: "authorization_code" }),
    signal: AbortSignal.timeout(10_000),
  });
  const json = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; scope?: string };
  if (!res.ok || !json.access_token) throw new GmailAuthError("Google did not accept the sign-in.");
  // Refuse a token that does not carry the read-only scope we asked for.
  if (json.scope && !json.scope.split(" ").includes(GMAIL_SCOPE)) throw new GmailAuthError("Gmail access was not granted.");
  return { accessToken: json.access_token, expiresIn: Math.max(60, Math.min(json.expires_in ?? 3300, 3300)) };
}

/** The mailbox address, so several connected mailboxes can be told apart. Null if Google will not say. */
export async function fetchProfileEmail(token: string, fetchImpl: Fetch = fetch): Promise<string | null> {
  try {
    const res = await fetchImpl("https://gmail.googleapis.com/gmail/v1/users/me/profile", {
      headers: { authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return null;
    const json = (await res.json().catch(() => ({}))) as { emailAddress?: string };
    const email = json.emailAddress?.trim().toLowerCase();
    return email && email.length <= 120 && /^[^\s@]+@[^\s@]+$/.test(email) ? email : null;
  } catch {
    return null;
  }
}

/** Best effort: tell Google to forget the token. */
export async function revokeToken(token: string, fetchImpl: Fetch = fetch): Promise<void> {
  try {
    await fetchImpl("https://oauth2.googleapis.com/revoke", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token }),
      signal: AbortSignal.timeout(5_000),
    });
  } catch {
    // the cookie is cleared regardless, and the token expires within the hour
  }
}

interface GmailHeader {
  name: string;
  value: string;
}
interface GmailPart {
  mimeType?: string;
  filename?: string;
  body?: { attachmentId?: string; size?: number; data?: string };
  parts?: GmailPart[];
}
interface GmailMessageMeta {
  id: string;
  snippet?: string;
  internalDate?: string;
  payload?: GmailPart & { headers?: GmailHeader[] };
}

/**
 * What Gmail is asked to return. Inline body data comes back for text parts only: an attachment has no inline data,
 * so PDF bytes are never in this response. A PDF is fetched separately, and only when it is a bill's PDF.
 */
const PART_FIELDS = "mimeType,filename,body(attachmentId,size,data)";
const MESSAGE_FIELDS = `snippet,internalDate,payload(headers,${PART_FIELDS},parts(${PART_FIELDS},parts(${PART_FIELDS},parts(${PART_FIELDS}))))`;

/** The first part of a given type that carries its own text, not an attachment. */
function textPart(part: GmailPart | undefined, mime: string, depth = 0): GmailPart | null {
  if (!part || depth > 6) return null;
  if (part.mimeType?.toLowerCase() === mime && part.body?.data && !part.filename) return part;
  for (const child of part.parts ?? []) {
    const found = textPart(child, mime, depth + 1);
    if (found) return found;
  }
  return null;
}

/** Removes markup and scripts, and turns line-ending markup into spaces, so "Total</td><td>$20" reads as "Total $20". */
export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style|head)\b[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&#(\d{1,7});/g, (_, n) => String.fromCodePoint(Math.min(Number(n), 0x10ffff)))
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/g, "'");
}

/** The message body as plain text: the plain part if there is one, otherwise the HTML with its markup removed. */
export function bodyTextOf(payload: GmailPart | undefined): string | undefined {
  const plain = textPart(payload, "text/plain");
  const html = plain ? null : textPart(payload, "text/html");
  const part = plain ?? html;
  const data = part?.body?.data;
  if (!part || !data || data.length > BODY_DATA_MAX) return undefined;
  const raw = Buffer.from(data, "base64url").toString("utf8");
  return tidy(html ? htmlToText(raw) : raw, BODY_TEXT_CHARS) || undefined;
}

/** Reads a PDF's text. Injected in tests; the real one is local and sends nothing anywhere. */
export type PdfReader = (bytes: Uint8Array) => Promise<string>;

export async function readPdfText(bytes: Uint8Array): Promise<string> {
  const pdf = await getDocumentProxy(bytes);
  const { text } = await extractText(pdf, { mergePages: true });
  return text.replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, PDF_TEXT_CHARS);
}

/** The first PDF attachment a message carries, if it is a small enough one with an id Gmail can serve. */
export function pdfAttachmentOf(part: GmailPart | undefined, depth = 0): { attachmentId: string } | null {
  if (!part || depth > 6) return null;
  const id = part.body?.attachmentId;
  if (part.mimeType?.toLowerCase() === "application/pdf" && id && /^[A-Za-z0-9_-]{4,300}$/.test(id) && (part.body?.size ?? 0) <= MAX_PDF_BYTES) {
    return { attachmentId: id };
  }
  for (const child of part.parts ?? []) {
    const found = pdfAttachmentOf(child, depth + 1);
    if (found) return found;
  }
  return null;
}

const header = (m: GmailMessageMeta, name: string) => m.payload?.headers?.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value ?? "";

/** A plain reason for a 403, so the user knows what to fix. Never includes the token. */
function refusalMessage(reason: string): string {
  if (/accessNotConfigured|SERVICE_DISABLED/i.test(reason)) return "The Gmail API is not enabled for this Google Cloud project.";
  if (/insufficient|scope/i.test(reason)) return "This connection does not have Gmail read access. Connect again and allow read-only access.";
  return `Google refused the Gmail request${reason ? ` (${reason})` : ""}.`;
}

async function gmailGet<T>(url: string, token: string, fetchImpl: Fetch): Promise<T> {
  const res = await fetchImpl(url, { headers: { authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15_000) });
  if (res.status === 401) throw new GmailAuthError("Your Gmail connection expired.");
  if (res.status === 403) {
    const body = (await res.json().catch(() => ({}))) as { error?: { errors?: { reason?: string }[]; status?: string } };
    const reason = body.error?.errors?.[0]?.reason ?? body.error?.status ?? "";
    if (/rateLimit|quota/i.test(reason)) throw new GmailRateError("Gmail asked us to slow down.");
    throw new GmailRefusedError(refusalMessage(reason));
  }
  if (res.status === 429) throw new GmailRateError("Gmail asked us to slow down.");
  if (!res.ok) throw new GmailError(`Gmail returned ${res.status}.`);
  return (await res.json()) as T;
}

/**
 * One PDF's text, or undefined when there is nothing usable. Google's auth and refusal errors still stop the scan,
 * because the whole mailbox is affected. A rate limit or an unreadable file only costs that one PDF.
 */
async function attachmentText(token: string, base: string, messageId: string, attachmentId: string, fetchImpl: Fetch, readPdf: PdfReader): Promise<string | undefined> {
  let data: string | undefined;
  try {
    data = (await gmailGet<{ data?: string }>(`${base}/${messageId}/attachments/${attachmentId}`, token, fetchImpl)).data;
  } catch (e) {
    if (e instanceof GmailAuthError || e instanceof GmailRefusedError) throw e;
    return undefined;
  }
  if (!data) return undefined;
  try {
    const bytes = Buffer.from(data, "base64url");
    if (bytes.length > MAX_PDF_BYTES || bytes.subarray(0, 5).toString("latin1") !== "%PDF-") return undefined;
    return tidy(await readPdf(new Uint8Array(bytes)), PDF_TEXT_CHARS) || undefined;
  } catch {
    return undefined; // a damaged or scanned-only PDF: nothing to read, and nothing is shown about it
  }
}

/** Fetch up to `max` likely-bill messages: headers, snippet, and the text of up to 25 attached PDFs. */
export async function fetchMailbox(token: string, opts: { max?: number; fetchImpl?: Fetch; readPdf?: PdfReader } = {}): Promise<MailMessage[]> {
  const max = Math.max(1, Math.min(opts.max ?? 80, 150));
  const fetchImpl = opts.fetchImpl ?? fetch;
  const readPdf = opts.readPdf ?? readPdfText;
  const base = "https://gmail.googleapis.com/gmail/v1/users/me/messages";

  const list = await gmailGet<{ messages?: { id: string }[] }>(`${base}?q=${encodeURIComponent(GMAIL_QUERY)}&maxResults=${max}`, token, fetchImpl);
  const ids = (list.messages ?? []).map((m) => m.id).filter((id) => /^[A-Za-z0-9_-]{6,40}$/.test(id));

  const out: MailMessage[] = [];
  let pdfBudget = MAX_PDFS_PER_MAILBOX;
  for (let i = 0; i < ids.length; i += 10) {
    const batch = await Promise.all(
      ids.slice(i, i + 10).map((id) => gmailGet<GmailMessageMeta>(`${base}/${id}?format=full&fields=${encodeURIComponent(MESSAGE_FIELDS)}`, token, fetchImpl)),
    );
    const texts = await Promise.all(
      batch.map((m) => {
        const pdf = pdfAttachmentOf(m.payload);
        if (!pdf || pdfBudget <= 0) return undefined;
        pdfBudget -= 1;
        return attachmentText(token, base, m.id, pdf.attachmentId, fetchImpl, readPdf);
      }),
    );
    batch.forEach((m, j) => {
      const ms = Number(m.internalDate);
      const attachmentTextValue = texts[j];
      const bodyTextValue = bodyTextOf(m.payload);
      out.push({
        id: m.id,
        from: tidy(header(m, "From"), 200),
        subject: tidy(header(m, "Subject"), 300),
        snippet: tidy(m.snippet ?? "", 300),
        date: Number.isFinite(ms) && ms > 0 ? new Date(ms).toISOString() : new Date(header(m, "Date") || Date.now()).toISOString(),
        ...(attachmentTextValue ? { attachmentText: attachmentTextValue } : {}),
        ...(bodyTextValue ? { bodyText: bodyTextValue } : {}),
      });
    });
  }
  return out;
}
