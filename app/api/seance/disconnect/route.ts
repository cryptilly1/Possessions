import { NextResponse } from "next/server";
import { resolveMode } from "@/lib/mode";
import { readCookie } from "@/lib/server/cookies";
import { revokeToken } from "@/lib/seance/gmail";

export const runtime = "nodejs";

/** Forget the connection: revoke the token at Google and delete the cookie. */
export async function POST(req: Request) {
  if (resolveMode(process.env.NEXT_PUBLIC_APP_MODE) !== "local") return NextResponse.json({ ok: true });
  const token = readCookie(req, "seance_token");
  if (token) await revokeToken(token);
  const res = NextResponse.json({ ok: true });
  res.cookies.set("seance_token", "", { path: "/api/seance", maxAge: 0 });
  return res;
}
