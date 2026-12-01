"use client";
import * as React from "react";
import atlas from "@/grimoire/atlas.json";
import { postPageProtection } from "@/lib/exorcist/page-channel";

type Detect = { detectPage(f: unknown): null | { vendor: string; origin: string; amountMinor?: number; currency?: string; cycle?: string }; collectFacts(d: Document, l: Location): { excerpt: string } };
type Guardian = {
  lookup(g: unknown[], vendor: string, origin: string): unknown;
  assess(c: unknown, excerpt: string, entry: unknown): unknown;
  show(o: { assessment: unknown; transport: { protect(item: unknown): Promise<{ ok: boolean }> } }): HTMLElement;
};
const pick = <T,>(m: unknown): T => ((m as { default?: T }).default ?? m) as T;

/**
 * Without the extension, the sample checkout still shows the Ward at the door, so anyone can try
 * pre-purchase protection. With the extension installed, its bridge says hello here and this steps aside.
 */
export function SampleGuardian() {
  React.useEffect(() => {
    let extension = false;
    let host: HTMLElement | null = null;
    const onHello = (e: MessageEvent) => {
      if (e.source === window && e.data?.type === "possession:extension") extension = true;
    };
    window.addEventListener("message", onHello);
    // The extension may have said hello before this listener existed. Its bridge also marks the page, and its own
    // Ward may already be showing. Either way, step aside.
    const extensionHere = () => extension || document.documentElement.hasAttribute("data-possession-extension") || !!document.querySelector("[data-possession-guardian]");
    const t = window.setTimeout(async () => {
      if (extensionHere()) return;
      const [detect, guardian] = await Promise.all([import("@/extension/detect.js").then(pick<Detect>), import("@/extension/guardian.js").then(pick<Guardian>)]);
      const facts = detect.collectFacts(document, location);
      const found = detect.detectPage(facts);
      if (!found || extensionHere()) return;
      const assessment = guardian.assess(found, facts.excerpt, guardian.lookup(atlas.vendors, found.vendor, found.origin));
      host = guardian.show({
        assessment,
        transport: {
          protect: async (item) => {
            postPageProtection(item);
            return { ok: true };
          },
        },
      });
    }, 900);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("message", onHello);
      host?.remove();
    };
  }, []);
  return null;
}
