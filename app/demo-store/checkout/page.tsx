"use client";

import * as React from "react";
import { SampleGuardian } from "@/components/guardian/sample-guardian";

/**
 * A pretend store, so the extension can be tried without buying anything. Nothing is submitted or charged.
 * The address contains /checkout, it has a card field, and it shows a recurring price, so the detector fires.
 */
export default function DemoCheckout() {
  const [done, setDone] = React.useState(false);
  return (
    <main className="mx-auto max-w-md space-y-5 p-6">
      {/* React hoists this into <head>. The extension uses it as the store's name. */}
      <meta property="og:site_name" content="Northwind Streaming" />
      <header>
        <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">Northwind Streaming · demo store</p>
        <h1 className="font-display text-2xl">Complete your membership</h1>
      </header>

      <section className="rounded-lg border border-border p-4">
        <p className="font-medium">Premium Family</p>
        <p className="text-sm text-muted-foreground">4 screens, no ads.</p>
        <p className="mt-2 text-2xl font-semibold">$14.99/month</p>
        <p className="text-xs text-muted-foreground">Start with a 7-day free trial. Billed monthly after that. Cancel anytime.</p>
      </section>

      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          setDone(true);
        }}
      >
        <label className="block text-sm">
          Card number
          <input autoComplete="cc-number" inputMode="numeric" placeholder="4242 4242 4242 4242" className="mt-1 h-9 w-full rounded-lg border border-input bg-transparent px-3" />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-sm">
            Expiry
            <input autoComplete="cc-exp" placeholder="MM / YY" className="mt-1 h-9 w-full rounded-lg border border-input bg-transparent px-3" />
          </label>
          <label className="block text-sm">
            CVC
            <input autoComplete="cc-csc" placeholder="123" className="mt-1 h-9 w-full rounded-lg border border-input bg-transparent px-3" />
          </label>
        </div>
        <button type="submit" className="h-10 w-full rounded-lg bg-primary text-primary-foreground">
          Start Membership
        </button>
      </form>

      <SampleGuardian />
      {done && (
        <p role="status" className="rounded-md border border-border bg-muted px-3 py-2 text-sm">
          This is a demo store. Nothing was submitted and nothing was charged.
        </p>
      )}
    </main>
  );
}
