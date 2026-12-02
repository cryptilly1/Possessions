"use client";

import { usePathname } from "next/navigation";
import * as React from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { useHaunt } from "@/lib/haunt/store";
import { useUi } from "@/lib/ui-store";
import { StepOutside } from "./step-outside";
import { LoginForm } from "./login-form";
import { BrandMark } from "@/components/art/brand-mark";

/** Sign in from inside the demo House. Afterwards the page reloads into your own House. */
export function SignInDialog() {
  const open = useUi((s) => s.signInOpen);
  const setOpen = useUi((s) => s.setSignInOpen);
  const pathname = usePathname();
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-sm border-[#e8862a]/30 shadow-[0_0_60px_-12px_rgba(232,134,42,0.45)]">
        <DialogTitle className="sr-only">Sign in with your own account</DialogTitle>
        <DialogDescription className="sr-only">Your own House is private. The demo House stays in this browser.</DialogDescription>
        <p className="text-center font-display text-sm tracking-[0.3em] text-muted-foreground">
          <BrandMark className="mr-1 align-[-0.2em]" /> POSSESSION
        </p>
        <React.Suspense fallback={null}>
          <LoginForm nextPath={pathname || "/house"} />
        </React.Suspense>
        <p className="text-center text-xs text-muted-foreground">
          The demo House stays as it is in this browser. Connecting Gmail in the Séance works only for accounts the developer has approved with Google.
        </p>
        <StepOutside
          onClick={() => {
            setOpen(false);
            useHaunt.getState().stepOutside();
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
