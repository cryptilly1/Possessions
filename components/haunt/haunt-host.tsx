"use client";

import { usePathname } from "next/navigation";
import * as React from "react";
import { cue } from "@/lib/haunt/audio";
import { hauntEnabled, useHaunt } from "@/lib/haunt/store";
import { Approach } from "./approach";
import { BatOverlay } from "./bats";
import { Jumpscare } from "./jumpscare";

const DUNGEON_KEY = "possession:dungeon-visits";

/**
 * Owns the scares: reads the visitor's settings, runs the approach scene, and fires bats
 * when a room opens or, now and then, as a flock that crosses the screen.
 */
export function HauntHost() {
  const pathname = usePathname();
  const init = useHaunt((s) => s.init);
  const ready = useHaunt((s) => s.ready);
  const level = useHaunt((s) => s.level);
  const reduced = useHaunt((s) => s.reduced);
  const automated = useHaunt((s) => s.automated);
  const burst = useHaunt((s) => s.burst);
  const enabled = hauntEnabled({ ready, level, reduced, automated });
  const lastPath = React.useRef<string | null>(null);

  React.useEffect(() => {
    init();
  }, [init]);

  // The Dungeon: the first visit each session always startles. After that it happens 1 time in 3,
  // or every time at Terrifying. The first page of a session is covered by the approach scene.
  React.useEffect(() => {
    const prev = lastPath.current;
    lastPath.current = pathname;
    if (!enabled || prev === null || prev === pathname) return;
    if (pathname !== "/dungeon") return;
    let visits = 0;
    try {
      visits = Number(window.sessionStorage.getItem(DUNGEON_KEY) ?? "0");
      window.sessionStorage.setItem(DUNGEON_KEY, String(visits + 1));
    } catch {
      // Without storage, treat every visit as the first.
    }
    if (visits === 0 || level === "terrifying" || Math.random() < 1 / 3) {
      burst("dungeon");
      cue.dungeon();
    }
  }, [pathname, enabled, level, burst]);

  // `?scare=1` fires the jumpscare on demand, for recording the demo. It still needs one click first, for audio.
  React.useEffect(() => {
    if (!ready) return;
    if (!new URLSearchParams(window.location.search).has("scare")) return;
    const go = () => {
      window.removeEventListener("pointerdown", go);
      window.setTimeout(
        () =>
          useHaunt.getState().jumpscare(
            { reason: "test", title: "Got you.", body: "That is the worst it gets. Scares only come from real things: a recall on something you own, or a House left alone too long.", action: { label: "Fair enough" } },
            { force: true },
          ),
        900,
      );
    };
    window.addEventListener("pointerdown", go);
    return () => window.removeEventListener("pointerdown", go);
  }, [ready]);

  // Ambient flock. Rare, never while the tab is hidden.
  React.useEffect(() => {
    if (!enabled) return;
    let timer: number;
    const schedule = () => {
      const [min, max] = level === "terrifying" ? [25_000, 50_000] : [50_000, 95_000];
      timer = window.setTimeout(() => {
        if (document.visibilityState === "visible") burst("cross");
        schedule();
      }, min + Math.random() * (max - min));
    };
    schedule();
    return () => window.clearTimeout(timer);
  }, [enabled, level, burst]);

  // The sample store plays a vendor's ordinary website. Nothing haunts it but the Exorcist.
  if (pathname.startsWith("/demo-store") || pathname.startsWith("/certificate")) return null;

  return (
    <>
      <Approach />
      <BatOverlay />
      <Jumpscare />
    </>
  );
}
