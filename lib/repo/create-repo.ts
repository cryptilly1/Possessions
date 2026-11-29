import { isJudgeMode } from "@/lib/mode";
import { getSupabaseBrowser } from "@/lib/supabase/client";
import { SessionRepo } from "./session-repo";
import { SupabaseRepo } from "./supabase-repo";
import type { HouseRepo } from "./types";

/** Pick the repo for this deployment. The only place that knows which mode we are in. */
export function createRepo(): HouseRepo {
  if (isJudgeMode) return new SessionRepo(window.localStorage);
  return new SupabaseRepo(getSupabaseBrowser());
}
