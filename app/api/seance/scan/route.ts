import { NextResponse } from "next/server";
import { resolveMode } from "@/lib/mode";
import { clientIp, rateLimit } from "@/lib/server/rate-limit";
import { readCookie } from "@/lib/server/cookies";
import { classifyMailbox } from "@/lib/seance/classify";
import { fetchMailbox, GmailAuthError, GmailRateError, GmailRefusedError } from "@/lib/seance/gmail";

export const runtime = "nodejs";
export const maxDuration = 45;

/**
 * Read likely bills from Gmail (metadata only), classify them by rules, and return a short candidate list.
 * Nothing from the mailbox is stored, logged or sent to a language model.
 */
export async function POST(req: Request) {
  if (resolveMode(process.env.NEXT_PUBLIC_APP_MODE) !== "local") return NextResponse.json({ error: "The demo uses a built-in mailbox." }, { status: 404 });
  if (!rateLimit(`seance:${clientIp(req)}`, 10, 600).ok) return NextResponse.json({ error: "Too many scans. Wait a few minutes." }, { status: 429 });

  const token = readCookie(req, "seance_token");
  if (!token) return NextResponse.json({ error: "not_connected" }, { status: 401 });

  try {
    const messages = await fetchMailbox(token);
    return NextResponse.json({ candidates: classifyMailbox(messages), scanned: messages.length });
  } catch (e) {
    if (e instanceof GmailAuthError) {
      const res = NextResponse.json({ error: "expired", message: e.message }, { status: 401 });
      res.cookies.set("seance_token", "", { path: "/api/seance", maxAge: 0 });
      return res;
    }
    // Google refused the request but the token is not known to be bad, so the connection stays.
    if (e instanceof GmailRefusedError) return NextResponse.json({ error: "refused", message: e.message }, { status: 403 });
    if (e instanceof GmailRateError) return NextResponse.json({ error: "Gmail asked us to slow down. Try again in a minute." }, { status: 429 });
    return NextResponse.json({ error: "Could not read the mailbox right now." }, { status: 502 });
  }
}
