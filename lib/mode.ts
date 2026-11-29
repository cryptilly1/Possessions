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

export const isJudgeMode = APP_MODE === "judge";
export const isLocalMode = APP_MODE === "local";
