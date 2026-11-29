import { NextResponse } from "next/server";
import { resolveMode } from "@/lib/mode";
import { supabaseAdmin, supabaseServer } from "@/lib/supabase/server";

export const runtime = "nodejs";

/**
 * Permanently delete the signed-in account, every House it owns (rows cascade), and its stored files.
 * Needs the service-role key, which only ever exists on the server.
 */
export async function DELETE(req: Request) {
  if (resolveMode(process.env.NEXT_PUBLIC_APP_MODE) !== "local") return NextResponse.json({ error: "Not available in the demo." }, { status: 404 });

  const body = (await req.json().catch(() => null)) as { confirm?: string } | null;
  if (body?.confirm !== "DELETE") return NextResponse.json({ error: "Type DELETE to confirm." }, { status: 400 });

  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getUser();
  const user = data.user;
  if (!user) return NextResponse.json({ error: "Sign in first." }, { status: 401 });

  const admin = supabaseAdmin();
  if (!admin) return NextResponse.json({ error: "Account deletion is not configured on this server." }, { status: 501 });

  // Files are not covered by the database cascade, so remove them first.
  const { data: houses } = await admin.from("houses").select("id").eq("owner_id", user.id);
  for (const h of houses ?? []) {
    const { data: files } = await admin.storage.from("evidence").list(h.id, { limit: 1000 });
    if (files?.length) await admin.storage.from("evidence").remove(files.map((f) => `${h.id}/${f.name}`));
  }

  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return NextResponse.json({ error: "Could not delete the account." }, { status: 500 });

  await supabase.auth.signOut();
  return NextResponse.json({ ok: true });
}
