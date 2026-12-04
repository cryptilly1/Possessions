import { NextResponse } from "next/server";
import { resolveMode } from "@/lib/mode";
import { clientIp, rateLimit } from "@/lib/server/rate-limit";
import { accountCookieName, accountsFrom } from "@/lib/seance/accounts";
import { classifyMailbox, type MailMessage } from "@/lib/seance/classify";
import { fetchMailbox, GmailAuthError, GmailRateError, GmailRefusedError } from "@/lib/seance/gmail";

export const runtime = "nodejs";
export const maxDuration = 45;

type Status = "ok" | "expired" | "refused" | "rate" | "error";
interface AccountStatus {
  id: string;
  email: string;
  status: Status;
  scanned: number;
  message?: string;
}

/**
 * Read likely bills from every connected mailbox (metadata only), classify them by rules, and return a short candidate list.
 * Nothing from a mailbox is stored, logged or sent to a language model. A mailbox that fails does not stop the others.
 */
export async function POST(req: Request) {
  if (resolveMode(process.env.NEXT_PUBLIC_APP_MODE) !== "local") return NextResponse.json({ error: "The demo uses a built-in mailbox." }, { status: 404 });
  if (!rateLimit(`seance:${clientIp(req)}`, 10, 600).ok) return NextResponse.json({ error: "Too many scans. Wait a few minutes." }, { status: 429 });

  const accounts = accountsFrom(req);
  if (!accounts.length) return NextResponse.json({ error: "not_connected" }, { status: 401 });

  const messages: MailMessage[] = [];
  const statuses: AccountStatus[] = [];
  for (const a of accounts) {
    const base = { id: a.id, email: a.email };
    try {
      const got = await fetchMailbox(a.token);
      messages.push(...got.map((m) => ({ ...m, mailbox: a.email })));
      statuses.push({ ...base, status: "ok", scanned: got.length });
    } catch (e) {
      if (e instanceof GmailAuthError) statuses.push({ ...base, status: "expired", scanned: 0, message: e.message });
      // Google refused the request but the token is not known to be bad, so the connection stays.
      else if (e instanceof GmailRefusedError) statuses.push({ ...base, status: "refused", scanned: 0, message: e.message });
      else if (e instanceof GmailRateError) statuses.push({ ...base, status: "rate", scanned: 0, message: "Gmail asked us to slow down." });
      else statuses.push({ ...base, status: "error", scanned: 0, message: "Could not read this mailbox right now." });
    }
  }

  // An expired mailbox forgets its token. The others are untouched.
  const finish = (res: NextResponse) => {
    for (const s of statuses) if (s.status === "expired") res.cookies.set(accountCookieName(s.id), "", { path: "/api/seance", maxAge: 0 });
    return res;
  };

  if (!statuses.some((s) => s.status === "ok")) {
    if (statuses.every((s) => s.status === "expired")) return finish(NextResponse.json({ error: "expired", message: "Your Gmail connection expired.", accounts: statuses }, { status: 401 }));
    const refused = statuses.find((s) => s.status === "refused");
    if (refused) return finish(NextResponse.json({ error: "refused", message: refused.message, accounts: statuses }, { status: 403 }));
    if (statuses.some((s) => s.status === "rate")) return finish(NextResponse.json({ error: "Gmail asked us to slow down. Try again in a minute.", accounts: statuses }, { status: 429 }));
    return finish(NextResponse.json({ error: "Could not read the mailbox right now.", accounts: statuses }, { status: 502 }));
  }

  return finish(NextResponse.json({ candidates: classifyMailbox(messages), scanned: messages.length, accounts: statuses }));
}
