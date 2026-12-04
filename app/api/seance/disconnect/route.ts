import { NextResponse } from "next/server";
import { resolveMode } from "@/lib/mode";
import { accountCookieName, accountsFrom } from "@/lib/seance/accounts";
import { revokeToken } from "@/lib/seance/gmail";

export const runtime = "nodejs";

/** Forget a connection: revoke its token at Google and delete the cookie. Send `{ id }` for one mailbox, nothing for all of them. */
export async function POST(req: Request) {
  if (resolveMode(process.env.NEXT_PUBLIC_APP_MODE) !== "local") return NextResponse.json({ ok: true });
  const body = (await req.json().catch(() => ({}))) as { id?: unknown };
  const id = typeof body.id === "string" ? body.id : null;
  const accounts = accountsFrom(req);
  const targets = id ? accounts.filter((a) => a.id === id) : accounts;

  await Promise.all(targets.map((a) => revokeToken(a.token)));
  const res = NextResponse.json({ ok: true });
  for (const a of targets) res.cookies.set(accountCookieName(a.id), "", { path: "/api/seance", maxAge: 0 });
  res.cookies.set("seance_token", "", { path: "/api/seance", maxAge: 0 }); // the old single-mailbox cookie is retired
  return res;
}
