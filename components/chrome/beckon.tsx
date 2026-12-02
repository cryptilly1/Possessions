"use client";
import { usePathname } from "next/navigation";
import * as React from "react";
import { cue } from "@/lib/haunt/audio";

/**
 * When a pop-up sends you to a page to show you something, the link ends in #id. On arrival, that thing
 * comes into view and beckons for a few seconds, with a soft bell, so there is no doubt what to look at.
 */
export function Beckon() {
  const pathname = usePathname();
  React.useEffect(() => {
    let timers: number[] = [];
    let tries = 0;
    let pending = false;
    const run = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (!id) {
        // After a click the router may not have written the #id into the URL yet.
        if (pending && tries++ < 10) timers.push(window.setTimeout(run, 80));
        return;
      }
      // The page may still be drawing its list. Look for a moment before giving up.
      const el = document.getElementById(id);
      if (!el) {
        if (tries++ < 20) timers.push(window.setTimeout(run, 100));
        return;
      }
      el.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "center" });
      el.removeAttribute("data-beckon");
      void el.offsetWidth; // restart the animation if it was already beckoning
      el.setAttribute("data-beckon", "");
      cue.beckon();
      timers.push(window.setTimeout(() => el.removeAttribute("data-beckon"), 3400));
    };
    const start = (fromClick = false) => {
      tries = 0;
      pending = fromClick;
      timers.forEach(clearTimeout);
      timers = [];
      timers.push(window.setTimeout(run, 120));
    };
    start();
    const onHash = () => start();
    // A link to #id on the page you are already on (e.g. a scare's button on the very page it scared you
    // on): Next.js updates the URL without a hashchange event and the path does not change, so catch the click.
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.("a[href*='#']");
      if (!(a instanceof HTMLAnchorElement) || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin === window.location.origin && url.pathname === window.location.pathname && url.hash) start(true);
    };
    // Capture: overlays such as the scare card stop their clicks from bubbling.
    window.addEventListener("hashchange", onHash);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("hashchange", onHash);
      document.removeEventListener("click", onClick, true);
      timers.forEach(clearTimeout);
    };
  }, [pathname]);
  return null;
}
