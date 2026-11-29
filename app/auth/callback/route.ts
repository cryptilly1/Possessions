import { NextResponse } from "next/server";
import { safeNext } from "@/lib/auth/guard";
import { supabaseServer } from "@/lib/supabase/server";

/** OAuth (Google) and email-confirmation links land here with a one-time code. */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = safeNext(searchParams.get("next"));

  if (code) {
    try {
      const supabase = await supabaseServer();
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) return NextResponse.redirect(new URL(next, origin));
    } catch {
      // fall through to the error redirect
    }
  }
  return NextResponse.redirect(new URL("/login?error=callback", origin));
}
