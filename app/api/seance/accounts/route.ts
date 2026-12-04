import { NextResponse } from "next/server";
import { resolveMode } from "@/lib/mode";
import { accountsFrom, MAX_MAILBOXES } from "@/lib/seance/accounts";

export const runtime = "nodejs";

/** Which mailboxes are connected right now. Returns addresses and ids only, never a token. */
export async function GET(req: Request) {
  if (resolveMode(process.env.NEXT_PUBLIC_APP_MODE) !== "local") return NextResponse.json({ error: "Not available in the demo." }, { status: 404 });
  const accounts = accountsFrom(req).map((a) => ({ id: a.id, email: a.email }));
  return NextResponse.json({ accounts, max: MAX_MAILBOXES }, { headers: { "cache-control": "no-store" } });
}
