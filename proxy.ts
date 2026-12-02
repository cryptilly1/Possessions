import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { authDecision } from "@/lib/auth/guard";
import { DEMO_COOKIE, resolveDemoDefault, resolveMode } from "@/lib/mode";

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

  let demo = request.cookies.get(DEMO_COOKIE)?.value === "1";
  // Opening the sign-in page ends a demo visit, before any script reads the cookie.
  // Signing in always wins: a real session ends any demo visit.
  const endingDemo = demo && (path === "/login" || hasUser);
  if (endingDemo) demo = false;

  let result: NextResponse;
  const defaultDemo = resolveDemoDefault(mode, process.env.NEXT_PUBLIC_DEMO_DEFAULT);
  switch (authDecision({ mode, path, hasUser, demo, defaultDemo })) {
    case "start-demo":
      // Set before the page's scripts run, so the app opens straight into the demo House.
      result = response;
      result.cookies.set(DEMO_COOKIE, "1", { path: "/", sameSite: "lax", maxAge: 60 * 60 * 24 * 7 });
      break;
    case "unauthorized":
      result = NextResponse.json({ error: "Sign in first." }, { status: 401 });
      break;
    case "to-login": {
      const login = new URL("/login", request.url);
      if (path !== "/") login.searchParams.set("next", path + request.nextUrl.search);
      result = NextResponse.redirect(login);
      break;
    }
    case "to-home":
      result = NextResponse.redirect(new URL("/house", request.url));
      break;
    default:
      result = response;
  }
  if (endingDemo) result.cookies.set(DEMO_COOKIE, "", { path: "/", maxAge: 0 });
  return result;
}

export const config = {
  // Skip static files and Next internals.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|zip)$).*)"],
};
