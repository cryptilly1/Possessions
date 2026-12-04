import { NextResponse } from "next/server";
import { resolveMode } from "@/lib/mode";
import { readCookie, safeEqual } from "@/lib/server/cookies";
import { accountCookieName, accountIdFor, accountsFrom, encodeAccount, MAX_MAILBOXES } from "@/lib/seance/accounts";
import { exchangeCode, fetchProfileEmail, googleConfig } from "@/lib/seance/gmail";

export const runtime = "nodejs";

const back = (req: Request, error?: string) => {
  const res = NextResponse.redirect(new URL(error ? `/seance?error=${error}` : "/seance?connected=1", req.url));
  res.cookies.set("seance_state", "", { path: "/api/seance", maxAge: 0 });
  return res;
};

/** Google sends the user here with a one-time code. The token goes straight into an httpOnly cookie for that mailbox. */
export async function GET(req: Request) {
  if (resolveMode(process.env.NEXT_PUBLIC_APP_MODE) !== "local") return NextResponse.json({ error: "Not available in the demo." }, { status: 404 });
  const url = new URL(req.url);

  if (url.searchParams.get("error")) return back(req, url.searchParams.get("error") === "access_denied" ? "denied" : "google");

  const state = url.searchParams.get("state");
  const expected = readCookie(req, "seance_state");
  if (!state || !expected || !safeEqual(state, expected)) return back(req, "state"); // forged or stale request

  const code = url.searchParams.get("code");
  const cfg = googleConfig();
  if (!code || !cfg) return back(req, "not_configured");

  try {
    const { accessToken, expiresIn } = await exchangeCode(cfg, code);
    const email = await fetchProfileEmail(accessToken);
    const id = accountIdFor(email);

    // Connecting the same mailbox again replaces it. A new one needs a free slot.
    const held = accountsFrom(req);
    if (!held.some((a) => a.id === id) && held.length >= MAX_MAILBOXES) return back(req, "limit");

    const res = back(req);
    res.cookies.set(accountCookieName(id), encodeAccount({ email: email ?? "Gmail account", token: accessToken }), {
      httpOnly: true,
      sameSite: "lax",
      secure: req.url.startsWith("https:"),
      path: "/api/seance",
      maxAge: expiresIn,
    });
    res.cookies.set("seance_token", "", { path: "/api/seance", maxAge: 0 }); // the old single-mailbox cookie is retired
    return res;
  } catch {
    return back(req, "exchange");
  }
}
