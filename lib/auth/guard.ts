import type { AppMode } from "@/lib/mode";

export type AuthDecision = "continue" | "to-login" | "to-home" | "unauthorized" | "start-demo";

/** Pages anyone may see. Everything else needs a session in local mode. */
const PUBLIC_ROOTS = ["/login", "/auth", "/certificate"];
/* /certificate renders a death certificate entirely from its link, with no House behind it, so a friend can open one. */

/** Exact match or a real path segment below it, so "/loginx" and "/authority" are not public. */
const isPublic = (path: string) => PUBLIC_ROOTS.some((root) => path === root || path.startsWith(root + "/"));

/**
 * A file from /public (a sound, a model, the extension zip): never a page visit. It must not start a demo
 * (the login page's own sounds would switch the demo back on) or be sent to sign in (the foyer would go silent).
 */
const isStaticFile = (path: string) => !path.startsWith("/api/") && /\.[a-z0-9]{2,5}$/i.test(path);

/**
 * What the proxy does with a request.
 *  - judge mode has no accounts, so everything continues.
 *  - local mode: pages need a session, the AI and account APIs return 401 so keys are never spent for strangers.
 */
/** The AI endpoints the demo House uses. Account, mailbox and storage APIs are never open to a demo visit. */
export const DEMO_APIS = ["/api/confess", "/api/curses", "/api/evidence/extract", "/api/transcribe"];

export function authDecision({
  mode,
  path,
  hasUser,
  demo = false,
  defaultDemo = false,
}: {
  mode: AppMode;
  path: string;
  hasUser: boolean;
  demo?: boolean;
  /** Visitors without an account are put in the demo instead of being sent to sign in. */
  defaultDemo?: boolean;
}): AuthDecision {
  if (mode !== "local") return "continue";
  if (isStaticFile(path)) return "continue";
  if (defaultDemo && !hasUser && !demo && !path.startsWith("/api/") && !isPublic(path)) return "start-demo";
  if (path.startsWith("/api/")) return hasUser || (demo && DEMO_APIS.includes(path)) ? "continue" : "unauthorized";
  // A demo visit sees the pages; its House lives in the browser. Going to /login ends the demo (see proxy).
  if (demo && !isPublic(path)) return "continue";
  if (isPublic(path)) return hasUser && path === "/login" ? "to-home" : "continue";
  return hasUser ? "continue" : "to-login";
}

/**
 * Only same-site paths may be used as a post-login destination. Anything else, including protocol-relative
 * URLs (//evil.com), backslash tricks and absolute URLs, falls back to the House. This prevents open redirects.
 */
export function safeNext(next: string | null | undefined, fallback = "/house"): string {
  if (!next) return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.includes("\\") || /[\u0000-\u001f]/.test(next)) return fallback;
  try {
    const u = new URL(next, "http://localhost");
    if (u.origin !== "http://localhost") return fallback;
    if (u.pathname.startsWith("/login") || u.pathname.startsWith("/auth/")) return fallback;
    return u.pathname + u.search + u.hash;
  } catch {
    return fallback;
  }
}

/** The sign-in page, remembering where the visitor was going. The login page re-checks `next` with safeNext. */
export function signInUrl(pathname: string, search = ""): string {
  const here = safeNext(pathname + search, "");
  return here ? `/login?next=${encodeURIComponent(here)}` : "/login";
}

/**
 * The House can find itself signed out after the server let the page through (an old tab, the Back button).
 * Send the visitor to sign in, but only once in a while: if the sign-in page sends them straight back,
 * stop and show the screen instead of bouncing between the two forever.
 */
export const SIGN_IN_RETRY_MS = 10_000;
export function shouldRedirectToSignIn(lastAt: number | null, now: number): boolean {
  return lastAt === null || !Number.isFinite(lastAt) || now - lastAt > SIGN_IN_RETRY_MS;
}

/** Plain-language messages for the errors Supabase Auth returns. */
export function friendlyAuthError(message: string | undefined | null): string {
  const m = (message ?? "").toLowerCase();
  if (m.includes("invalid login credentials")) return "That email and password do not match.";
  if (m.includes("email not confirmed")) return "Confirm your email first. Check your inbox for the link.";
  if (m.includes("already registered") || m.includes("already been registered")) return "An account with that email already exists. Try signing in.";
  if (m.includes("password") && m.includes("least")) return "Use a longer password: at least 8 characters.";
  if (m.includes("rate limit") || m.includes("too many")) return "Too many attempts. Wait a minute and try again.";
  if (m.includes("fetch") || m.includes("network")) return "Could not reach the server. Check your connection.";
  return message?.trim() || "Something went wrong. Try again.";
}
