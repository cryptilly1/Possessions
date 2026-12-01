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
    const run = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (!id) return;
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
    const start = () => {
      tries = 0;
      timers.forEach(clearTimeout);
      timers = [];
      timers.push(window.setTimeout(run, 120));
    };
    start();
    window.addEventListener("hashchange", start);
    return () => {
      window.removeEventListener("hashchange", start);
      timers.forEach(clearTimeout);
    };
  }, [pathname]);
  return null;
}
