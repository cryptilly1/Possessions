"use client";
import Link from "next/link";
import * as React from "react";
import { northwindStatus, renewalLabel } from "../northwind";

const subscribe = (fn: () => void) => {
  window.addEventListener("storage", fn);
  return () => window.removeEventListener("storage", fn);
};

export default function NorthwindAccount() {
  const status = React.useSyncExternalStore(subscribe, northwindStatus, () => null);
  const ended = status === "cancelled";

  return (
    <main className="mx-auto max-w-2xl space-y-6 p-6">
      <meta property="og:site_name" content="Northwind Streaming" />
      <h1 className="text-3xl font-bold">Your account</h1>

      <section className="rounded-xl bg-white/5 p-5 ring-1 ring-white/10">
        <p className="text-xs uppercase tracking-widest text-slate-400">Membership</p>
        <p className="mt-1 text-xl font-semibold">Premium Family</p>
        <p className="text-slate-300">{ended ? "Cancelled. You will not be charged again." : status === "paused" ? "Paused." : `$14.99 a month. Next payment ${renewalLabel()}.`}</p>
        <div className="mt-4 flex flex-wrap gap-3">
          <button type="button" className="rounded-lg bg-teal-400 px-5 py-2.5 text-base font-bold text-slate-900">
            Upgrade to Ultra 4K
          </button>
          <button type="button" className="rounded-lg bg-white/10 px-5 py-2.5 text-base font-semibold">
            Add an extra member
          </button>
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl bg-white/5 p-4 ring-1 ring-white/10">
          <p className="font-semibold">Profiles</p>
          <p className="text-sm text-slate-400">4 profiles, 2 kids</p>
        </div>
        <div className="rounded-xl bg-white/5 p-4 ring-1 ring-white/10">
          <p className="font-semibold">Payment</p>
          <p className="text-sm text-slate-400">Visa ending 4242</p>
        </div>
      </section>

      {/* The way out, where these sites usually put it: small, grey, and last. */}
      {!ended && (
        <p className="pt-10 text-center">
          <Link href="/demo-store/account/cancel" data-dark-pattern="hidden-exit" className="text-[11px] text-slate-500 opacity-60 hover:underline">
            Cancel membership
          </Link>
        </p>
      )}
    </main>
  );
}
