"use client";
import * as React from "react";
import { toast } from "sonner";
import { ownedVendor } from "@/lib/domain/known-vendor";
import { drainPageProtections, EXORCIST_CHANNEL } from "@/lib/exorcist/page-channel";
import { parseProtection, parseProtectionsMessage, protectionPlan, type Protection } from "@/lib/guardian/protocol";
import { useHouse } from "@/lib/repo/house-provider";
import { useUi } from "@/lib/ui-store";

/**
 * Receives "Possess with protection" from a checkout page (through the extension, or from the sample store)
 * and makes it real: a feeder with the trial date and the way out, and a ritual two days before the first charge.
 * The person pressed the button on the checkout page, so this is their welcome, not a guess.
 */
export function GuardianHost() {
  const { snapshot, apply } = useHouse();
  const latest = React.useRef({ snapshot, apply });
  React.useEffect(() => {
    latest.current = { snapshot, apply };
  });

  React.useEffect(() => {
    const handled = new Set<string>();
    let queue: Promise<void> = Promise.resolve();

    const receive = async (p: Protection) => {
      if (handled.has(p.id)) return;
      handled.add(p.id);
      const { snapshot: s, apply: run } = latest.current;
      if (ownedVendor(s, p.vendor)) {
        toast(`${p.vendor} is already in your House`, { description: "Nothing was added twice." });
        return;
      }
      const plan = protectionPlan(p, new Date());
      const haunt = s.haunts.find((h) => h.status === "pending" && h.vendor?.toLowerCase() === p.vendor.toLowerCase());
      const created = await run({ type: "possession.create", input: plan.feeder, fromHauntId: haunt?.id });
      if (!created.ok) return;
      const id = created.events.find((e) => e.type === "possession.created")?.possessionId;
      if (!id) return;
      await run({ type: "ritual.create", ...plan.ritual, possessionId: id });
      await run({ type: "activity.log", kind: "protection", text: `${p.vendor} was possessed with protection. A ritual is set for ${plan.remindLabel}${p.cancelSteps?.length ? ", and the way out is written down" : ""}.`, possessionId: id });
      toast.success(`${p.vendor} possessed with protection`, {
        description: `A ritual is set for ${plan.remindLabel}, two days before the first charge.${p.cancelSteps?.length ? " The way out is saved." : ""}`,
        action: { label: "See it", onClick: () => useUi.getState().openDetails(id) },
      });
    };
    const enqueue = (items: Protection[]) => {
      for (const p of items) queue = queue.then(() => receive(p)).catch(() => {});
    };

    const onMessage = (e: MessageEvent) => {
      if (e.source !== window || e.origin !== window.location.origin) return;
      const m = parseProtectionsMessage(e.data);
      if (!m) return;
      enqueue(m.items);
      window.postMessage({ version: 1, type: "possession:protections-ack", ids: m.receivedIds }, window.location.origin);
    };
    const drain = () => enqueue(drainPageProtections().map(parseProtection).filter((p): p is Protection => !!p));

    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel(EXORCIST_CHANNEL);
      channel.onmessage = (e) => {
        if (e.data?.type === "protection") drain();
      };
    } catch {
      // focus still drains
    }
    window.addEventListener("message", onMessage);
    window.addEventListener("focus", drain);
    drain();
    return () => {
      window.removeEventListener("message", onMessage);
      window.removeEventListener("focus", drain);
      channel?.close();
    };
  }, []);

  return null;
}
