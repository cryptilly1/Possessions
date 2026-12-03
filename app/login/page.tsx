"use client";

import * as React from "react";
import { EntranceBackdrop } from "@/components/entrance/entrance-backdrop";
import { NightScene } from "@/components/haunt/approach";
import { startAmbient, unlock } from "@/lib/haunt/audio";
import { hauntEnabled, useHaunt } from "@/lib/haunt/store";
import { LoginForm } from "@/components/auth/login-form";
import { Button } from "@/components/ui/button";
import { APP_MODE, DEMO_DEFAULT, startDemo } from "@/lib/mode";
import { BrandMark } from "@/components/art/brand-mark";
import { StepOutside } from "@/components/auth/step-outside";
import { GateCall, GateSkip, GateSoundSign, GateTitle } from "@/components/entrance/gate-controls";


const WALKED_KEY = "possession:login-walked";
const subscribeNoop = () => () => {};
function readWalked() {
  try {
    return window.localStorage.getItem(WALKED_KEY) === "1";
  } catch {
    return true;
  }
}

/**
 * The way in: you stand at the gate of the Hollow House, walk up between the graves, the door opens,
 * and the register is waiting inside. The walk plays the first time; after that you start inside.
 */
export default function LoginPage() {
  const ready = useHaunt((s) => s.ready);
  const level = useHaunt((s) => s.level);
  const reduced = useHaunt((s) => s.reduced);
  const automated = useHaunt((s) => s.automated);
  const walkedBefore = React.useSyncExternalStore(subscribeNoop, readWalked, () => true);
  const [stage, setStage] = React.useState<"gate" | "walking" | "inside" | "returning">("gate");
  // Once you step back outside, you choose again: the page no longer starts you inside.
  const [wentOut, setWentOut] = React.useState(false);
  const startInside = ready && !wentOut && (walkedBefore || !hauntEnabled({ ready, level, reduced, automated }));
  const current = startInside ? "inside" : stage;
  const stepOutside = () => {
    unlock();
    setWentOut(true);
    setStage("returning");
  };
  const backAtGate = React.useCallback(() => setStage("gate"), []);
  const enterRef = React.useRef<HTMLButtonElement>(null);
  React.useEffect(() => {
    if (ready && current === "gate") enterRef.current?.focus();
  }, [ready, current]);
  const arrive = React.useCallback(() => {
    setStage("inside");
    try {
      window.localStorage.setItem(WALKED_KEY, "1");
      // Walking in here counts as the welcome scene too, so the House does not make you walk twice.
      window.localStorage.setItem("possession:approach", "1");
    } catch {
      // The walk will play again next time. Harmless.
    }
  }, []);
  const enter = () => {
    if (unlock() && hauntEnabled(useHaunt.getState())) startAmbient();
    setStage("walking");
  };

  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-black p-4" data-testid="login-entrance" data-stage={current}>
      {ready && (
        <div aria-hidden className="absolute inset-0">
          <EntranceBackdrop
            stage={current}
            reducedMotion={reduced}
            onArrive={arrive}
            onBack={backAtGate}
            fallback={
              <div className="login-night absolute inset-0">
                <NightScene />
                <div className="login-fog" />
                <div className="approach-vignette" />
              </div>
            }
          />
          <div className="login-vignette" />
        </div>
      )}

      {/* The same gate as the first visit's approach: title, sound sign, the call to enter, the extension note. */}
      {ready && (current === "gate" || current === "returning") && <GateSoundSign />}
      {ready && current === "gate" && (
        <>
          <GateTitle />
          <GateCall
            enterRef={enterRef}
            onEnter={enter}
            onInstall={() => {
              // Where the demo is the front door (Vercel), /extension opens in the demo House, as from the first
              // visit's gate. Without a demo there is no House to open it in, so hand over the extension itself.
              window.location.assign(DEMO_DEFAULT ? "/extension" : "/possession-extension.zip");
            }}
          />
          <GateSkip backInside={wentOut} onClick={arrive} />
        </>
      )}

      {ready && current === "inside" && (
        <div className="login-card relative z-10 w-full max-w-sm rounded-xl border border-[#e8862a]/30 bg-card/88 p-6 shadow-[0_0_60px_-12px_rgba(232,134,42,0.45)] backdrop-blur-md">
          <p className="mb-4 text-center font-display text-sm tracking-[0.3em] text-muted-foreground">
            <BrandMark className="mr-1 align-[-0.2em]" /> POSSESSIONS
          </p>
          <React.Suspense fallback={null}>
            <LoginForm />
          </React.Suspense>
          <div className="mt-3">
            <StepOutside onClick={stepOutside} />
          </div>
          {/* With accounts on, the reception always offers the demo: opening /login has already ended any demo visit. */}
          {APP_MODE === "local" && (
            <div className="mt-5 space-y-2 border-t border-border pt-4 text-center">
              <Button type="button" variant="outline" className="w-full" onClick={startDemo}>
                Explore the demo House
              </Button>
              <p className="text-xs text-muted-foreground">No account. A seeded House that lives only in this browser.</p>
            </div>
          )}
        </div>
      )}
    </main>
  );
}
