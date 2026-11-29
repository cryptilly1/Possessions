"use client";

import * as React from "react";
import { isLocalMode } from "@/lib/mode";
import { getSupabaseBrowser, supabaseConfigured } from "@/lib/supabase/client";

/** The signed-in user's email, in local mode. Null in the demo or while loading. */
export function useAuthUser(): { email: string | null; provider: string | null } {
  const [user, setUser] = React.useState<{ email: string | null; provider: string | null }>({ email: null, provider: null });
  React.useEffect(() => {
    if (!isLocalMode || !supabaseConfigured()) return;
    let alive = true;
    void getSupabaseBrowser()
      .auth.getUser()
      .then(({ data }) => {
        if (alive && data.user) setUser({ email: data.user.email ?? null, provider: (data.user.app_metadata?.provider as string) ?? null });
      });
    return () => {
      alive = false;
    };
  }, []);
  return user;
}

export async function signOut(scope: "local" | "global" = "local") {
  await getSupabaseBrowser().auth.signOut({ scope });
  // A hard navigation on purpose: it drops the previous user's House from memory.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- full page load is required to clear in-memory House state
  window.location.assign("/login");
}
