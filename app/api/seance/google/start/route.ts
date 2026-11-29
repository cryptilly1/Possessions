import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { resolveMode } from "@/lib/mode";
import { buildAuthUrl, googleConfig } from "@/lib/seance/gmail";

export const runtime = "nodejs";

/** Begin the Gmail connection. Local mode only: the demo uses a built-in mailbox and never contacts Google. */
export async function GET(req: Request) {
  if (resolveMode(process.env.NEXT_PUBLIC_APP_MODE) !== "local") return NextResponse.json({ error: "Not available in the demo." }, { status: 404 });
  const cfg = googleConfig();
  if (!cfg) return NextResponse.redirect(new URL("/seance?error=not_configured", req.url));

  const state = randomUUID();
  const res = NextResponse.redirect(buildAuthUrl(cfg, state));
  // Anti-forgery: the callback only proceeds if Google hands back the same value this browser holds.
  res.cookies.set("seance_state", state, { httpOnly: true, sameSite: "lax", secure: req.url.startsWith("https:"), path: "/api/seance", maxAge: 600 });
  return res;
}
