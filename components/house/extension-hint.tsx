"use client";
import Link from "next/link";
import * as React from "react";
import { ExternalLink, Puzzle, X } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useUi } from "@/lib/ui-store";
import { cn } from "@/lib/utils";

const KEY = "possession:extension-hint";

/**
 * The Exorcist and the Ward at the door live in the browser extension. A page can only tell it is there once it is
 * installed *and* connected to this House: its bridge then marks the page and says hello. Without that, say so once,
 * and offer the sample checkout so the whole flow can be tried anyway.
 */
export function ExtensionHint() {
  const live = useUi((s) => s.extensionLive);
  const [show, setShow] = React.useState(false);
  React.useEffect(() => {
    let dismissed = false;
    try {
      dismissed = localStorage.getItem(KEY) === "dismissed";
    } catch {
      dismissed = false;
    }
    if (dismissed) return;
    // Give the bridge a moment to say hello before deciding it is not there.
    const t = window.setTimeout(() => setShow(!document.documentElement.hasAttribute("data-possession-extension")), 1800);
    return () => window.clearTimeout(t);
  }, []);
  if (!show || live) return null;
  const dismiss = () => {
    try {
      localStorage.setItem(KEY, "dismissed");
    } catch {
      // not remembered; it hides for this visit
    }
    setShow(false);
  };
  return (
    <Card className="mb-6 border-ember/40" data-testid="extension-hint">
      <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <Puzzle className="size-6 shrink-0 text-ember" aria-hidden />
        <div className="min-w-0 flex-1 text-sm">
          <p className="font-medium">The Exorcist travels in a browser extension, and it is not here yet.</p>
          <p className="text-muted-foreground">
            Install it (or connect it to this House) to be warned at checkouts and to let the Exorcist walk real cancel pages. No extension? Try the{" "}
            <strong className="text-foreground">Northwind sample checkout</strong>: it plays a real subscription checkout, then lets you send the Exorcist after it.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <a href="/demo-store/checkout" target="_blank" rel="noreferrer" className={cn(buttonVariants({ size: "sm" }), "gap-1")}>
            Try the Northwind checkout <ExternalLink />
          </a>
          <Link href="/extension" className={buttonVariants({ size: "sm", variant: "outline" })}>
            Install the extension
          </Link>
          <Button size="icon-sm" variant="ghost" aria-label="Dismiss" onClick={dismiss}>
            <X />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
