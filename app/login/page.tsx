"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import * as React from "react";
import { EntranceBackdrop } from "@/components/entrance/entrance-backdrop";
import { NightScene } from "@/components/haunt/approach";
import { startAmbient, unlock } from "@/lib/haunt/audio";
import { hauntEnabled, useHaunt } from "@/lib/haunt/store";
import { Field } from "@/components/shared/field";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { friendlyAuthError, safeNext } from "@/lib/auth/guard";
import { isJudgeMode, startDemo } from "@/lib/mode";
import { getSupabaseBrowser, supabaseConfigured } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";

type Mode = "signin" | "signup" | "reset";

function GoogleMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
      <path fill="#4285F4" d="M23 12.3c0-.8-.1-1.5-.2-2.2H12v4.2h6.2a5.3 5.3 0 0 1-2.3 3.5v2.9h3.7c2.2-2 3.4-5 3.4-8.4Z" />
      <path fill="#34A853" d="M12 23.5c3.1 0 5.7-1 7.6-2.8l-3.7-2.9c-1 .7-2.3 1.1-3.9 1.1-3 0-5.5-2-6.4-4.7H1.8v3A11.5 11.5 0 0 0 12 23.5Z" />
      <path fill="#FBBC05" d="M5.6 14.2a6.9 6.9 0 0 1 0-4.4v-3H1.8a11.5 11.5 0 0 0 0 10.4l3.8-3Z" />
      <path fill="#EA4335" d="M12 5.4c1.7 0 3.2.6 4.4 1.7l3.3-3.3A11.5 11.5 0 0 0 1.8 6.8l3.8 3C6.5 7.4 9 5.4 12 5.4Z" />
    </svg>
  );
}

function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const [mode, setMode] = React.useState<Mode>("signin");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(params.get("error") ? "That sign-in link did not work. Try again." : null);
  const [notice, setNotice] = React.useState<string | null>(null);

  if (isJudgeMode) {
    return (
      <div className="space-y-4 text-center">
        <h1 className="font-display text-2xl tracking-wide">The demo needs no account</h1>
        <p className="text-sm text-muted-foreground">
          You are looking at a demo House. Everything you change stays in this browser, and the Reset demo button restores the story.
        </p>
        <Link href="/house" className={cn(buttonVariants(), "w-full")}>
          Enter the House
        </Link>
      </div>
    );
  }

  if (!supabaseConfigured()) {
    return (
      <div className="space-y-2 text-center" role="alert">
        <h1 className="font-display text-xl">Sign-in is not configured</h1>
        <p className="text-sm text-muted-foreground">Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in .env.local, then restart the server.</p>
      </div>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError("Enter a valid email address.");
    if (mode !== "reset" && password.length < 8) return setError("Use a password of at least 8 characters.");
    setBusy(true);
    try {
      const supabase = getSupabaseBrowser();
      if (mode === "reset") {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${location.origin}/auth/callback?next=/sanctum` });
        if (error) throw error;
        setNotice("If that address has an account, a reset link is on its way.");
      } else if (mode === "signup") {
        const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}` } });
        if (error) throw error;
        if (data.session) router.replace(next);
        else setNotice("Check your inbox. Click the link we sent to confirm your email, then come back and sign in.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        router.replace(next);
        router.refresh();
      }
    } catch (err) {
      setError(friendlyAuthError(err instanceof Error ? err.message : String(err)));
    } finally {
      setBusy(false);
    }
  };

  const google = async () => {
    setError(null);
    const { error } = await getSupabaseBrowser().auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
    });
    if (error) setError(friendlyAuthError(error.message));
  };

  const title = mode === "signin" ? "Enter the House" : mode === "signup" ? "Claim a House" : "Reset your password";

  return (
    <form onSubmit={submit} noValidate className="space-y-4">
      <div className="text-center">
        <h1 className="font-display text-2xl tracking-wide">{title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {mode === "reset" ? "We will email you a link." : "Your House is private. Only you can open it."}
        </p>
      </div>

      {mode !== "reset" && (
        <>
          <Button type="button" variant="outline" className="w-full gap-2" onClick={() => void google()}>
            <GoogleMark /> Continue with Google
          </Button>
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className="h-px flex-1 bg-border" /> or <span className="h-px flex-1 bg-border" />
          </div>
        </>
      )}

      <Field label="Email" htmlFor="l-email">
        <Input id="l-email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
      </Field>
      {mode !== "reset" && (
        <Field label="Password" htmlFor="l-password" hint={mode === "signup" ? "At least 8 characters." : undefined}>
          <Input id="l-password" type="password" autoComplete={mode === "signup" ? "new-password" : "current-password"} value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
      )}

      {error && (
        <p role="alert" className="rounded-md border border-blood/40 bg-blood/10 px-3 py-2 text-sm text-blood">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-md border border-ecto/40 bg-ecto/10 px-3 py-2 text-sm text-ecto">
          {notice}
        </p>
      )}

      <Button type="submit" className="w-full" disabled={busy}>
        {mode === "signin" ? "Sign in" : mode === "signup" ? "Create account" : "Send reset link"}
      </Button>

      <div className="flex justify-between text-xs text-muted-foreground">
        {mode === "signin" ? (
          <>
            <button type="button" className="underline underline-offset-2" onClick={() => setMode("signup")}>
              Create an account
            </button>
            <button type="button" className="underline underline-offset-2" onClick={() => setMode("reset")}>
              Forgot password?
            </button>
          </>
        ) : (
          <button type="button" className="underline underline-offset-2" onClick={() => setMode("signin")}>
            Back to sign in
          </button>
        )}
      </div>
    </form>
  );
}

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
  const [stage, setStage] = React.useState<"gate" | "walking" | "inside">("gate");
  const startInside = ready && (walkedBefore || !hauntEnabled({ ready, level, reduced, automated }));
  const current = startInside ? "inside" : stage;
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

      {ready && current === "gate" && (
        <div className="relative z-10 flex flex-col items-center gap-6 text-center">
          <p className="approach-title-still font-display text-3xl tracking-[0.5em] text-[#ece6cf] md:text-5xl">POSSESSION</p>
          <p className="approach-sub-still font-display text-sm tracking-[0.3em] text-[#c9bfa3]/80 md:text-base">Someone left the gate open…</p>
          <button
            type="button"
            autoFocus
            onClick={enter}
            className="approach-enter font-display mt-[22vh] rounded-sm border border-[#e8862a]/60 bg-black/50 px-7 py-3 text-sm tracking-[0.35em] text-[#ece6cf] uppercase hover:bg-[#e8862a]/15 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#e8862a]"
          >
            Enter, if you dare
          </button>
          <button type="button" onClick={arrive} className="text-[0.7rem] tracking-[0.2em] text-white/50 uppercase underline-offset-4 hover:underline">
            Skip the walk
          </button>
        </div>
      )}

      {ready && current === "inside" && (
        <div className="login-card relative z-10 w-full max-w-sm rounded-xl border border-[#e8862a]/30 bg-card/88 p-6 shadow-[0_0_60px_-12px_rgba(232,134,42,0.45)] backdrop-blur-md">
          <p className="mb-4 text-center font-display text-sm tracking-[0.3em] text-muted-foreground">
            <span className="text-blood">⛧</span> POSSESSION
          </p>
          <React.Suspense fallback={null}>
            <LoginForm />
          </React.Suspense>
          {!isJudgeMode && (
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
