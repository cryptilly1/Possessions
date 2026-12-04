import { createHash, randomUUID } from "node:crypto";
import { readCookiesWithPrefix } from "@/lib/server/cookies";

/**
 * Connected mailboxes. Each one is its own httpOnly cookie that lasts under an hour, holding the access token and the
 * mailbox address (so the person can tell them apart). Nothing is stored on a server, and there is no refresh token.
 */
export const MAX_MAILBOXES = 3;
const PREFIX = "seance_acct_";
const ID = /^[a-f0-9]{8,16}$/;

export interface MailboxAccount {
  id: string;
  /** The mailbox address, or "Gmail account" when Google would not say. */
  email: string;
  token: string;
}

export const accountCookieName = (id: string) => `${PREFIX}${id}`;

/** The same mailbox always gets the same id, so connecting it again replaces it instead of adding a second. */
export const accountIdFor = (email: string | null): string =>
  email ? createHash("sha256").update(email.toLowerCase()).digest("hex").slice(0, 12) : randomUUID().replace(/-/g, "").slice(0, 12);

export const encodeAccount = (a: { email: string; token: string }): string => JSON.stringify({ e: a.email, t: a.token });

/** The mailboxes whose cookies came with this request. Malformed cookies are ignored. */
export function accountsFrom(req: Request): MailboxAccount[] {
  const out: MailboxAccount[] = [];
  for (const [name, value] of readCookiesWithPrefix(req, PREFIX)) {
    const id = name.slice(PREFIX.length);
    if (!ID.test(id)) continue;
    try {
      const j = JSON.parse(value) as { e?: unknown; t?: unknown };
      if (typeof j.t !== "string" || !j.t || typeof j.e !== "string") continue;
      out.push({ id, email: j.e.slice(0, 120), token: j.t });
    } catch {
      // not ours
    }
    if (out.length >= MAX_MAILBOXES) break;
  }
  return out;
}
