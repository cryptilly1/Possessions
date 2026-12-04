"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { shouldRedirectToSignIn, signInUrl } from "@/lib/auth/guard";
import { isLocalMode } from "@/lib/mode";
import { useHouseContext } from "@/lib/repo/house-provider";

const REDIRECT_KEY = "possession.signin.redirect";

/** A full page load on purpose: it drops the previous visit's House from memory and runs the proxy again. */
const goTo = (url: string) => window.location.replace(url);

/**
 * Holds the page back until the House has opened, so every page can assume data exists.
 * Signed out (an old tab, or Back after signing out): go to sign-in and come back here afterwards.
 */
export function HouseGate({ children, redirect = goTo }: { children: React.ReactNode; redirect?: (url: string) => void }) {
  const { status, error, reload } = useHouseContext();
  const pathname = usePathname();
  const signedOut = status === "error" && error === "Not signed in." && isLocalMode;
  // Set when signed out and there is nowhere to send the visitor (just sent already, or storage is blocked).
  const [stuck, setStuck] = React.useState(false);

  React.useEffect(() => {
    if (status !== "ready") return;
    try {
      window.sessionStorage.removeItem(REDIRECT_KEY); // a House that opened ends the loop guard
    } catch {
      // Storage blocked: nothing to clear.
    }
  }, [status]);

  React.useEffect(() => {
    if (!signedOut) return;
    let last: number | null = null;
    try {
      const raw = window.sessionStorage.getItem(REDIRECT_KEY);
      last = raw === null ? null : Number(raw);
    } catch {
      // Storage blocked: treat as never redirected.
    }
    // Deferred a tick, like the House's own load, so no state is set inside the effect body.
    const giveUp = () => void Promise.resolve().then(() => setStuck(true));
    if (!shouldRedirectToSignIn(last, Date.now())) return giveUp();
    try {
      window.sessionStorage.setItem(REDIRECT_KEY, String(Date.now()));
    } catch {
      // Without storage the loop guard is lost, so do not redirect at all.
      return giveUp();
    }
    redirect(signInUrl(pathname ?? "/house", window.location.search));
  }, [signedOut, pathname, redirect]);

  if (status === "ready") return <>{children}</>;

  // Signed out: the stirring screen holds until we know whether the visitor is being sent to sign in.
  if (status === "error" && (!signedOut || stuck)) {
    return (
      <div className="mx-auto flex min-h-[60dvh] max-w-md flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="font-display text-xl tracking-wide">The House would not open</p>
        <p className="text-sm text-muted-foreground">{signedOut ? "Sign in to open your House." : error}</p>
        <div className="flex gap-2">
          {signedOut ? (
            <Link href={signInUrl(pathname ?? "/house")}>
              <Button>Sign in</Button>
            </Link>
          ) : null}
          <Button variant="outline" onClick={() => void reload()}>
            Try again
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-[60dvh] items-center justify-center" role="status" aria-live="polite">
      <p className="animate-pulse-slow font-display tracking-[0.3em] text-muted-foreground">THE HOUSE STIRS…</p>
    </div>
  );
}
