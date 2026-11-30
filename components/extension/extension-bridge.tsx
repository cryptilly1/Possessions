"use client";

import * as React from "react";
import { toast } from "sonner";
import { ownedVendor, queuedVendor } from "@/lib/domain/known-vendor";
import { parseExtensionMessage, PROTOCOL_VERSION, toHauntInputs } from "@/lib/extension/protocol";
import { useHouseContext } from "@/lib/repo/house-provider";
import { useUi } from "@/lib/ui-store";

/**
 * Listens for the browser extension. Messages arrive through the extension's bridge script as window messages.
 *
 * Trust: only messages that came from this very window and this very origin are considered (an iframe or another
 * tab cannot post here), and every message is validated before anything is read from it. Haunts only ever land in
 * the review inbox. Nothing is added to the House without a person welcoming it.
 */
export function ExtensionBridge() {
  const { snapshot, apply } = useHouseContext();
  const latest = React.useRef({ snapshot, apply });
  React.useEffect(() => {
    latest.current = { snapshot, apply };
  });

  React.useEffect(() => {
    const post = (message: Record<string, unknown>) => window.postMessage({ version: PROTOCOL_VERSION, ...message }, window.location.origin);

    // Two deliveries can land back to back (the extension answers both "hello" and "app-ready", and React's dev
    // mode runs this effect twice). The House snapshot lags behind each save, so checking it alone lets both through.
    // So messages are handled strictly one at a time, and every vendor added here is remembered immediately.
    const addedHere = new Set<string>();
    let queue: Promise<void> = Promise.resolve();

    const handle = async (data: unknown) => {
      const msg = parseExtensionMessage(data);
      if (!msg) return;
      const { snapshot: s, apply: run } = latest.current;
      if (!s) return;

      if (msg.kind === "hello") {
        useUi.getState().setExtensionLive(true);
        if (!s.house.crossing.extensionConnected) {
          await run({ type: "house.update", patch: { crossing: { ...s.house.crossing, extensionConnected: true } } });
        }
        return;
      }

      const fresh = msg.candidates.filter((c) => {
        const key = c.vendor.toLowerCase();
        if (addedHere.has(key) || ownedVendor(s, c.vendor) || queuedVendor(s, c.vendor)) return false;
        addedHere.add(key); // claimed before the save finishes, so a second delivery cannot slip past
        return true;
      });
      if (fresh.length) {
        const r = await run({ type: "haunt.add", haunts: toHauntInputs(fresh, s.house.currency) });
        if (r.ok) toast(`${fresh.length} haunt${fresh.length === 1 ? "" : "s"} caught by the extension`, { description: "Review them in Haunts." });
        else fresh.forEach((c) => addedHere.delete(c.vendor.toLowerCase())); // it was refused, so allow a later retry
      }
      // Tell the extension everything it sent is dealt with, so it does not send it again.
      post({ type: "possession:ack", ids: msg.receivedIds });
    };

    const onMessage = (e: MessageEvent) => {
      if (e.source !== window || e.origin !== window.location.origin) return;
      queue = queue.then(() => handle(e.data)).catch(() => {});
    };

    window.addEventListener("message", onMessage);
    // The page is ready to hear from the extension. This also prompts it to deliver anything it queued while we were closed.
    post({ type: "possession:app-ready" });
    return () => window.removeEventListener("message", onMessage);
  }, []);

  return null;
}
