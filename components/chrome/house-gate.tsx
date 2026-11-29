"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { isLocalMode } from "@/lib/mode";
import { useHouseContext } from "@/lib/repo/house-provider";

/** Holds the page back until the House has opened, so every page can assume data exists. */
export function HouseGate({ children }: { children: React.ReactNode }) {
  const { status, error, reload } = useHouseContext();

  if (status === "ready") return <>{children}</>;

  if (status === "error") {
    const signedOut = error === "Not signed in.";
    return (
      <div className="mx-auto flex min-h-[60dvh] max-w-md flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="font-display text-xl tracking-wide">The House would not open</p>
        <p className="text-sm text-muted-foreground">
          {signedOut && isLocalMode ? "Sign in to open your House." : error}
        </p>
        <div className="flex gap-2">
          {signedOut && isLocalMode ? (
            <Link href="/login">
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
