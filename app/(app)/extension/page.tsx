"use client";

import Link from "next/link";
import * as React from "react";
import { CheckCircle2, Circle, Copy, Download, ExternalLink, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/shared/page-header";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { queuedVendor, ownedVendor } from "@/lib/domain/known-vendor";
import { isJudgeMode } from "@/lib/mode";
import { useHouse } from "@/lib/repo/house-provider";
import { cn } from "@/lib/utils";
import { PracticeExorcism } from "@/components/exorcist/practice-exorcism";

const STEPS = [
  "Download the extension below and unzip it. You get a folder.",
  "In Chrome (or Edge, Brave, Arc), open chrome://extensions and turn on Developer mode.",
  "Choose Load unpacked, and select that folder.",
  "Come back to this tab, open Possession from the toolbar (the keyhole), and press Connect this House. Chrome asks once; say yes.",
];

const noSubscribe = () => () => {};

/** What the extension's bridge has marked on this page: installed, and which House it delivers to. */
function subscribeMarks(on: () => void) {
  const mo = new MutationObserver(on);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-possession-extension", "data-possession-connected-elsewhere"] });
  return () => mo.disconnect();
}
const readMarks = () => {
  const d = document.documentElement;
  return `${d.getAttribute("data-possession-extension") ?? ""}|${d.getAttribute("data-possession-connected-elsewhere") ?? ""}`;
};

/** The address to give the extension if you would rather type it: wherever this House is open right now. */
function HouseAddress() {
  const origin = React.useSyncExternalStore(noSubscribe, () => window.location.origin, () => "");
  if (!origin) return null;
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-muted/30 px-3 py-2 text-sm" data-testid="house-address">
      <span className="text-muted-foreground">Or type this address:</span>
      <code className="font-mono text-foreground">{origin}</code>
      <Button
        size="xs"
        variant="ghost"
        onClick={() => void navigator.clipboard?.writeText(origin).then(() => toast.success("Address copied"))}
        aria-label="Copy the House address"
      >
        <Copy /> Copy
      </Button>
    </div>
  );
}

export default function ExtensionPage() {
  const { snapshot, apply } = useHouse();
  const connected = snapshot.house.crossing.extensionConnected;
  const [installedVersion, elsewhere] = React.useSyncExternalStore(subscribeMarks, readMarks, () => "|").split("|");

  const simulate = async () => {
    const vendor = "Northwind Streaming";
    if (ownedVendor(snapshot, vendor) || queuedVendor(snapshot, vendor)) return toast("That one is already in the House or waiting as a haunt.");
    const r = await apply({
      type: "haunt.add",
      haunts: [{ source: "extension", title: `${vendor} checkout`, vendor, amountMinor: 1499, currency: snapshot.house.currency, cycle: "monthly", suggestedKind: "feeder", sourceRef: "Simulated: no extension was involved" }],
    });
    if (r.ok) toast.success("A simulated detection arrived", { description: "Open Haunts to review it." });
  };

  return (
    <>
      <PageHeader
        kicker="Browser extension that detects checkouts"
        title="Haunt detector"
        description="When you are about to start a subscription or a free trial, the extension notices and sends it here for review. You decide what comes in."
      />

      <Card className="mb-4">
        <CardContent className="flex items-center gap-3">
          {connected ? <CheckCircle2 className="size-6 text-ecto" /> : <Circle className="size-6 text-muted-foreground" />}
          <div className="flex-1">
            <p className="font-medium" data-testid="extension-status">{connected ? "The extension has connected to this House." : "No extension has connected yet."}</p>
            <p className="text-xs text-muted-foreground">This reflects a real connection. It is not ticked by clicking anything on this page.</p>
            {installedVersion && elsewhere && (
              <p className="mt-1 text-xs text-ember" data-testid="extension-elsewhere">
                The extension (version {installedVersion}) is installed here but delivers to {elsewhere}. To use this House instead, open the
                extension on this tab and press Connect this House.
              </p>
            )}
          </div>
          <Link href="/haunts" className={buttonVariants({ variant: "outline", size: "sm" })}>
            Open haunts
          </Link>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardContent className="space-y-3">
            <h2 className="font-display text-lg tracking-wide">Install it</h2>
            <ol className="list-decimal space-y-1.5 pl-5 text-sm">
              {STEPS.map((s) => (
                <li key={s}>{s}</li>
              ))}
            </ol>
            <HouseAddress />
            <p className="text-xs text-muted-foreground">It is not on the Chrome Web Store yet, so it loads from a folder. You can read every file in it first.</p>
            <div className="flex flex-wrap gap-2">
              <a href="/possession-extension.zip" download className={cn(buttonVariants({ size: "sm" }), "gap-1")} data-testid="extension-download">
                <Download /> Download the extension
              </a>
              <Link href="/demo-store/checkout" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "gap-1")}>
                Try it on a sample checkout <ExternalLink />
              </Link>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="space-y-3">
            <h2 className="flex items-center gap-2 font-display text-lg tracking-wide">
              <ShieldCheck className="size-5 text-ecto" /> What it sees, and does not
            </h2>
            <ul className="list-disc space-y-1.5 pl-5 text-sm">
              <li>It only acts on a page that looks like a checkout <em>and</em> shows a recurring charge or a trial. A normal shopping cart is ignored.</li>
              <li>It sends the site&apos;s name, its address (without the path or anything after it), and a price and cycle if one is shown.</li>
              <li>It never reads or sends card numbers, form entries, cookies, or the page text.</li>
              <li>By default it does nothing until you press its button on a page. Automatic detection is optional, and asks for permission first.</li>
              <li>It talks only to this app, in your own browser. No server in between.</li>
              <li>Today it reports checkouts. It does not report which sites you visit, so it cannot yet tell the House that you stopped using something.</li>
            </ul>
          </CardContent>
        </Card>
      </div>

      <Card className="mt-4 border-blood/30">
        <CardContent className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <h2 className="font-display text-lg tracking-wide">Before you pay: a Ward at the door</h2>
            <p className="text-sm text-muted-foreground">
              On a subscription checkout it shows when the first charge lands, what it costs a year, and how hard the Grimoire says leaving is. <strong>Possess with protection</strong> adds it to this House with a ritual set two days before the first charge and the way out written down.
            </p>
            <a href="/demo-store/checkout" target="_blank" rel="noreferrer" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "gap-1")} data-testid="guardian-try">
              Try it on the sample checkout <ExternalLink />
            </a>
          </div>
          <div className="space-y-2">
            <h2 className="font-display text-lg tracking-wide">Leaving: the live Exorcist</h2>
            <p className="text-sm text-muted-foreground">It walks a cancel flow for you, names each dark pattern on screen, and waits for your click before the last step. The confirmation comes home as Evidence.</p>
            <PracticeExorcism compact />
          </div>
          <p className="text-xs text-muted-foreground md:col-span-2">Without the extension, both work on the sample store, because it lives on this site. With it, they work on real vendors&apos; pages.</p>
        </CardContent>
      </Card>

      {isJudgeMode && (
        <Card className="mt-4 border-dashed">
          <CardContent className="flex flex-wrap items-center justify-between gap-3">
            <div className="max-w-xl">
              <h2 className="font-display text-base tracking-wide">No extension installed?</h2>
              <p className="text-sm text-muted-foreground">Simulate what it would send, to see the review flow. This is labelled as simulated and does not count as a connection.</p>
            </div>
            <Button variant="outline" onClick={() => void simulate()}>
              Simulate a detection
            </Button>
          </CardContent>
        </Card>
      )}
    </>
  );
}
