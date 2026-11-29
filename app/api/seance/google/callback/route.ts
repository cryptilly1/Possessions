import { NextResponse } from "next/server";
import { resolveMode } from "@/lib/mode";
import { readCookie, safeEqual } from "@/lib/server/cookies";
import { exchangeCode, googleConfig } from "@/lib/seance/gmail";

export const runtime = "nodejs";

const back = (req: Request, error?: string) => {
  const res = NextResponse.redirect(new URL(error ? `/seance?error=${error}` : "/seance?connected=1", req.url));
  res.cookies.set("seance_state", "", { path: "/api/seance", maxAge: 0 });
  return res;
};

/** Google sends the user here with a one-time code. The token goes straight into an httpOnly cookie. */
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
    const res = back(req);
    res.cookies.set("seance_token", accessToken, { httpOnly: true, sameSite: "lax", secure: req.url.startsWith("https:"), path: "/api/seance", maxAge: expiresIn });
    return res;
  } catch {
    return back(req, "exchange");
  }
}
