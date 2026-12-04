/**
 * Possession runs in two modes from one codebase.
 *  - judge: Vercel deploy. No login, no database. Seeded House kept in the browser.
 *  - local: Localhost. Real Supabase auth, database and storage.
 */
export type AppMode = "judge" | "local";

export function resolveMode(raw: string | undefined | null): AppMode {
  return raw?.trim().toLowerCase() === "local" ? "local" : "judge";
}

/** Judge is the safe default so a missing env var can never expose a private House. */
export const APP_MODE: AppMode = resolveMode(process.env.NEXT_PUBLIC_APP_MODE);

/**
 * Local mode can also open the seeded demo House from the login page, without an account.
 * A browser cookie marks that visit. It only ever switches to the demo (browser storage, no database),
 * never into anyone's real House. The proxy lets it reach the pages and the demo's AI endpoints.
 */
export const DEMO_COOKIE = "possession-demo";
/**
 * One deploy for judges and real users: with accounts on (local mode) and NEXT_PUBLIC_DEMO_DEFAULT=1,
 * a visitor who is not signed in lands in the demo House, and can sign in from there.
 */
export const DEMO_DEFAULT = APP_MODE === "local" && process.env.NEXT_PUBLIC_DEMO_DEFAULT === "1";
export const resolveDemoDefault = (mode: AppMode, raw: string | undefined) => mode === "local" && raw === "1";
function readDemoCookie(): boolean {
  if (typeof document === "undefined") return false;
  return document.cookie.split(";").some((c) => c.trim() === `${DEMO_COOKIE}=1`);
}
/** This browser is exploring the demo House while the app runs in local mode. */
export const isDemoSession = APP_MODE === "local" && readDemoCookie();
/** The demo House in browser storage: the Vercel deploy, or a local demo session. */
export const isJudgeMode = APP_MODE === "judge" || isDemoSession;
export const isLocalMode = !isJudgeMode;

/** Open the demo House. A full page load so every module re-reads the mode. */
export function startDemo() {
  document.cookie = `${DEMO_COOKIE}=1; path=/; max-age=${60 * 60 * 24 * 7}; samesite=lax`;
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full load is required so every module re-reads the mode
  window.location.assign("/house");
}
/** Forget the demo visit in this browser. Called before any sign-in, so the next page reads the real mode. */
export function forgetDemoVisit() {
  document.cookie = `${DEMO_COOKIE}=; path=/; max-age=0; samesite=lax`;
}
/** Leave the demo and go back to the real sign-in. */
export function endDemo() {
  forgetDemoVisit();
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full load drops the demo House from memory
  window.location.assign("/login");
}
