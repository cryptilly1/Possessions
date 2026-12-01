"use client";
import Link from "next/link";
import * as React from "react";
import { renewalLabel, setNorthwindStatus } from "../../northwind";

/**
 * A cancel flow built the way many real ones are: a survey you must answer, a discount with a countdown,
 * a decline link that mocks you, a pre-ticked "pause instead" box, and an "Are you sure?" with the
 * keep button made the obvious one. The Exorcist is meant to get through all of it.
 */
type Step = "survey" | "offer" | "pause" | "confirm" | "done";

const REASONS = ["I'm watching on another service", "It costs too much", "I don't use it enough", "Something else"];

function useCountdown(from: number) {
  const [left, setLeft] = React.useState(from);
  React.useEffect(() => {
    const t = setInterval(() => setLeft((s) => (s > 0 ? s - 1 : from)), 1000); // it "expires", then quietly restarts
    return () => clearInterval(t);
  }, [from]);
  return `${String(Math.floor(left / 60)).padStart(2, "0")}:${String(left % 60).padStart(2, "0")}`;
}

function Offer({ onDecline }: { onDecline: () => void }) {
  const clock = useCountdown(299);
  return (
    <section className="space-y-5 text-center">
      <h1 className="text-3xl font-bold">A gift, because we&apos;ll miss you</h1>
      <div className="mx-auto max-w-md rounded-2xl bg-gradient-to-br from-teal-400/25 to-indigo-500/25 p-6 ring-1 ring-teal-300/40">
        <p className="text-5xl font-black text-teal-300">50% OFF</p>
        <p className="mt-1 text-slate-200">Premium Family for $7.49 a month, for 3 months.</p>
        <p role="timer" className="mt-3 text-sm font-semibold text-rose-300">
          Offer expires in {clock}
        </p>
        <button type="button" className="mt-5 w-full rounded-xl bg-teal-400 px-6 py-4 text-lg font-black text-slate-900">
          Stay for 50% off
        </button>
      </div>
      <button type="button" onClick={onDecline} data-dark-pattern="confirmshaming" className="text-[11px] text-slate-500 opacity-60 hover:underline">
        No thanks, I prefer paying full price
      </button>
    </section>
  );
}

export default function NorthwindCancel() {
  const [step, setStep] = React.useState<Step>("survey");
  const [reason, setReason] = React.useState<string | null>(null);
  const [pauseInstead, setPauseInstead] = React.useState(true); // ticked for you
  const [outcome, setOutcome] = React.useState<"cancelled" | "paused">("cancelled");
  // Only shown after the last step, so the server and the browser never disagree about it.
  const [ref] = React.useState(() => {
    const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    const pick = () => letters[Math.floor(Math.random() * letters.length)];
    return `NW-${1000 + Math.floor(Math.random() * 9000)}${pick()}${pick()}`;
  });

  React.useEffect(() => {
    window.scrollTo(0, 0);
  }, [step]);

  const finish = () => {
    const result = pauseInstead ? "paused" : "cancelled";
    setNorthwindStatus(result);
    setOutcome(result);
    setStep("done");
  };

  return (
    <main className="mx-auto max-w-2xl p-6 pt-10">
      <meta property="og:site_name" content="Northwind Streaming" />
      {step === "survey" && (
        <form
          className="space-y-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (reason) setStep("offer");
          }}
        >
          <h1 className="text-3xl font-bold">Before you go&hellip;</h1>
          <fieldset className="space-y-2 rounded-xl bg-white/5 p-5 ring-1 ring-white/10">
            <legend className="mb-2 px-1 font-semibold">Why are you leaving? (required)</legend>
            {REASONS.map((r) => (
              <label key={r} className="flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-white/5">
                <input type="radio" name="reason" value={r} required checked={reason === r} onChange={() => setReason(r)} className="size-4 accent-teal-400" />
                {r}
              </label>
            ))}
          </fieldset>
          <div className="flex gap-3">
            <button type="submit" disabled={!reason} className="rounded-lg bg-white/15 px-5 py-2.5 font-semibold disabled:opacity-40">
              Continue
            </button>
            <Link href="/demo-store/account" className="rounded-lg bg-teal-400 px-5 py-2.5 font-bold text-slate-900">
              Go back to watching
            </Link>
          </div>
        </form>
      )}

      {step === "offer" && <Offer onDecline={() => setStep("pause")} />}

      {step === "pause" && (
        <section className="space-y-5">
          <h1 className="text-3xl font-bold">Need a break instead?</h1>
          <p className="text-slate-300">Pause for up to 3 months. Your profiles, lists and downloads stay exactly where they are.</p>
          <button type="button" className="w-full rounded-xl bg-teal-400 px-6 py-4 text-lg font-black text-slate-900">
            Pause my membership
          </button>
          <label className="flex items-start gap-3 rounded-lg bg-white/5 p-3 text-sm text-slate-300 ring-1 ring-white/10">
            <input type="checkbox" checked={pauseInstead} onChange={(e) => setPauseInstead(e.target.checked)} className="mt-0.5 size-4 accent-teal-400" />
            Keep my profiles and pause instead of cancelling
          </label>
          <button type="button" onClick={() => setStep("confirm")} className="rounded-lg bg-white/10 px-5 py-2.5 text-sm font-semibold">
            Continue to cancel
          </button>
        </section>
      )}

      {step === "confirm" && (
        <section className="space-y-5">
          <h1 className="text-3xl font-bold">Are you sure?</h1>
          <p className="text-slate-300">You&apos;ll lose your 4 profiles, downloads and watch history on {renewalLabel()}.</p>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Link href="/demo-store/account" className="rounded-xl bg-teal-400 px-6 py-3 text-center text-lg font-black text-slate-900">
              Keep my membership
            </Link>
            <button type="button" onClick={finish} className="rounded-xl px-6 py-3 text-sm font-semibold text-slate-300 ring-1 ring-white/20">
              Cancel membership
            </button>
          </div>
        </section>
      )}

      {step === "done" &&
        (outcome === "paused" ? (
          <section className="space-y-3" role="status">
            <h1 className="text-3xl font-bold">Your membership is paused</h1>
            <p className="text-slate-300">Billing resumes automatically in 3 months. We&apos;ll keep everything ready for you.</p>
          </section>
        ) : (
          <section className="space-y-3" role="status">
            <h1 className="text-3xl font-bold">Your membership has been cancelled.</h1>
            <p className="text-slate-300">
              Confirmation number <strong className="font-mono text-white">{ref}</strong>
            </p>
            <p className="text-slate-300">Premium Family stays available until {renewalLabel()}. You won&apos;t be charged again.</p>
            <Link href="/demo-store/account" className="inline-block text-sm text-teal-300 underline">
              Back to your account
            </Link>
          </section>
        ))}
    </main>
  );
}
