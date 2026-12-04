import type { MailMessage } from "./classify";
import { tidy } from "./classify";

/**
 * Gmail access for the Séance. Read-only, metadata only, and the token is never stored.
 *
 *  - scope: gmail.readonly (it cannot send, delete or modify anything)
 *  - we ask Gmail for sender, subject, date and its own short snippet. We never request message bodies.
 *  - the access token lives in an httpOnly cookie for under an hour. There is no refresh token and no database row.
 */
export const GMAIL_SCOPE = "https://www.googleapis.com/auth/gmail.readonly";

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
interface GmailMessageMeta {
  id: string;
  snippet?: string;
  internalDate?: string;
  payload?: { headers?: GmailHeader[] };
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

/** Fetch up to `max` likely-bill messages as metadata only. */
export async function fetchMailbox(token: string, opts: { max?: number; fetchImpl?: Fetch } = {}): Promise<MailMessage[]> {
  const max = Math.max(1, Math.min(opts.max ?? 80, 150));
  const fetchImpl = opts.fetchImpl ?? fetch;
  const base = "https://gmail.googleapis.com/gmail/v1/users/me/messages";

  const list = await gmailGet<{ messages?: { id: string }[] }>(`${base}?q=${encodeURIComponent(GMAIL_QUERY)}&maxResults=${max}`, token, fetchImpl);
  const ids = (list.messages ?? []).map((m) => m.id).filter((id) => /^[A-Za-z0-9_-]{6,40}$/.test(id));

  const out: MailMessage[] = [];
  for (let i = 0; i < ids.length; i += 10) {
    const batch = await Promise.all(
      ids.slice(i, i + 10).map((id) =>
        gmailGet<GmailMessageMeta>(`${base}/${id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject&metadataHeaders=Date`, token, fetchImpl),
      ),
    );
    for (const m of batch) {
      const ms = Number(m.internalDate);
      out.push({
        id: m.id,
        from: tidy(header(m, "From"), 200),
        subject: tidy(header(m, "Subject"), 300),
        snippet: tidy(m.snippet ?? "", 300),
        date: Number.isFinite(ms) && ms > 0 ? new Date(ms).toISOString() : new Date(header(m, "Date") || Date.now()).toISOString(),
      });
    }
  }
  return out;
}
