import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { authDecision } from "@/lib/auth/guard";
import { resolveMode } from "@/lib/mode";

/**
 * Runs before every request in local mode: refreshes the Supabase session and applies authDecision.
 * In judge mode (the Vercel demo) there are no accounts and this does nothing.
 */
export async function proxy(request: NextRequest) {
  const mode = resolveMode(process.env.NEXT_PUBLIC_APP_MODE);
  if (mode !== "local") return NextResponse.next();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const path = request.nextUrl.pathname;

  let response = NextResponse.next({ request });
  let hasUser = false;

  if (url && anon) {
    const supabase = createServerClient(url, anon, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list) => {
          list.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    });
    // getUser() asks Supabase to validate the token. getSession() would trust the cookie blindly.
    const { data } = await supabase.auth.getUser();
    hasUser = Boolean(data.user);
  }

  switch (authDecision({ mode, path, hasUser })) {
    case "unauthorized":
      return NextResponse.json({ error: "Sign in first." }, { status: 401 });
    case "to-login": {
      const login = new URL("/login", request.url);
      if (path !== "/") login.searchParams.set("next", path + request.nextUrl.search);
      return NextResponse.redirect(login);
    }
    case "to-home":
      return NextResponse.redirect(new URL("/house", request.url));
    default:
      return response;
  }
}

export const config = {
  // Skip static files and Next internals.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
