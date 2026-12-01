"use client";

import { usePathname, useRouter } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";
import { computeRituals, filterRituals } from "@/lib/engine";
import { cue, play, preload, unlock, whenLoaded } from "@/lib/haunt/audio";
import { hauntEnabled, useHaunt } from "@/lib/haunt/store";
import { useHouse, useIntel } from "@/lib/repo/house-provider";
import { Apparition } from "./apparition";

const ONCE = (key: string) => {
  try {
    if (sessionStorage.getItem(key)) return false;
    sessionStorage.setItem(key, "1");
    return true;
  } catch {
    return false;
  }
};
const busy = () => !!document.querySelector('[role="dialog"], [role="alertdialog"], [data-testid="approach"], [data-testid="jumpscare"], [data-testid="cauldron"]');

const EYE_ICON =
  "data:image/svg+xml," +
  encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><rect width='64' height='64' fill='#050307'/><path d='M4 32 Q32 8 60 32 Q32 56 4 32 Z' fill='#e9e2d0'/><circle cx='32' cy='32' r='12' fill='#b3130f'/><circle cx='32' cy='32' r='5' fill='#000'/></svg>`,
  );

/** The House notices things. Every behaviour here waits for a real reason, and all of them obey the fright level. */
export function HouseMoods() {
  const pathname = usePathname();
  const router = useRouter();
  const { snapshot, now } = useHouse();
  const { vitality } = useIntel();
  const ready = useHaunt((s) => s.ready);
  const level = useHaunt((s) => s.level);
  const reduced = useHaunt((s) => s.reduced);
  const automated = useHaunt((s) => s.automated);
  const jumpscare = useHaunt((s) => s.jumpscare);
  const enabled = hauntEnabled({ ready, level, reduced, automated });
  // "armed": mounted but invisible while you are away, so the face is ready the instant you return.
  const [glimpse, setGlimpse] = React.useState<"off" | "armed" | "show">("off");
  const [lightsOut, setLightsOut] = React.useState(false);
  const [lantern, setLantern] = React.useState({ x: 0, y: 0 });

  // 16. A weak House flickers. Below 40 vitality the lights are never quite steady.
  React.useEffect(() => {
    const low = enabled && vitality.score < 40;
    document.body.toggleAttribute("data-house-weak", low);
    return () => document.body.removeAttribute("data-house-weak");
  }, [enabled, vitality.score]);

  // 15. Three knocks when a ritual is overdue. Once a visit, with the way to answer it.
  const overdueList = React.useMemo(() => filterRituals(computeRituals(snapshot, now), "overdue", now), [snapshot, now]);
  const overdue = overdueList.length;
  const firstOverdue = overdueList[0]?.id;
  React.useEffect(() => {
    if (!enabled || overdue === 0) return;
    const t = window.setTimeout(() => {
      if (!ONCE("possession:knocked")) return;
      cue.knocks();
      toast("Something knocks.", {
        description: `${overdue} ritual${overdue === 1 ? " is" : "s are"} overdue. It will not stop until you answer.`,
        action: { label: "Answer the door", onClick: () => router.push(firstOverdue ? `/rituals#${firstOverdue}` : "/rituals") },
      });
    }, 7000);
    return () => window.clearTimeout(t);
  }, [enabled, overdue, firstOverdue, router]);

  // 5. Opening the Curses with a live recall: the face, then what to do about it.
  React.useEffect(() => {
    if (!enabled || pathname !== "/hexes") return;
    const curse = snapshot.curses.find((c) => c.status === "active");
    if (!curse) return;
    const owner = snapshot.possessions.find((p) => p.id === curse.possessionId);
    const t = window.setTimeout(() => {
      if (busy() || !ONCE("possession:curse-scared")) return;
      jumpscare({
        reason: "curse",
        title: `Your ${owner?.name ?? "possession"} is hexed.`,
        body: `${curse.title}. ${curse.remedy ?? curse.hazard}`,
        action: { label: "Show me the remedy", href: `/hexes#${curse.id}` },
      });
    }, 1600);
    return () => window.clearTimeout(t);
  }, [enabled, pathname, snapshot, jumpscare]);

  // 6. The third time down into the Dungeon, the lights go out.
  React.useEffect(() => {
    if (!enabled || pathname !== "/dungeon") return;
    let n = 0;
    try {
      n = Number(sessionStorage.getItem("possession:dungeon-count") ?? "0") + 1;
      sessionStorage.setItem("possession:dungeon-count", String(n));
    } catch {
      return;
    }
    if (n !== 3) return;
    const start = window.setTimeout(() => {
      setLightsOut(true);
      cue.hush(2.6);
      play("heartbeat", { volume: 0.7, duration: 3 });
      cue.footstepsPast();
    }, 900);
    const strike = window.setTimeout(() => {
      setLightsOut(false);
      jumpscare(
        { reason: "dungeon", title: "It followed you down.", body: "Three visits. The Dungeon knows your step now. The worst thing in it is still waiting for you.", action: { label: "Face it", href: "/dungeon" } },
        { force: true },
      );
    }, 4100);
    return () => {
      window.clearTimeout(start);
      window.clearTimeout(strike);
      setLightsOut(false);
    };
  }, [enabled, pathname, jumpscare]);
  React.useEffect(() => {
    if (!lightsOut) return;
    const on = (e: PointerEvent) => setLantern({ x: e.clientX, y: e.clientY });
    window.addEventListener("pointermove", on);
    return () => window.removeEventListener("pointermove", on);
  }, [lightsOut]);

  // 8. Leave the tab and it calls you back. Come back, and for a moment something is standing there.
  React.useEffect(() => {
    if (!enabled) return;
    const icon = document.querySelector<HTMLLinkElement>("link[rel~='icon']");
    const original = { title: document.title, icon: icon?.href };
    let leftAt = 0;
    let shown = 0;
    let hide = 0;
    const onVis = async () => {
      if (document.visibilityState === "hidden") {
        leftAt = Date.now();
        original.title = document.title;
        document.title = "Come back…";
        if (icon) icon.href = EYE_ICON;
        if (shown < 2) {
          // Ready before you return: the face's shader compiles out of sight, and its sounds load.
          setGlimpse("armed");
          preload(["impact", "moan"]);
        }
        return;
      }
      document.title = original.title;
      if (icon && original.icon) icon.href = original.icon;
      const away = Date.now() - leftAt;
      if (leftAt && away > 4000 && shown < 2 && !busy() && !useHaunt.getState().scare && (shown === 0 || Math.random() < 0.4)) {
        shown++;
        // The audio wakes with the tab. Wait until it and the sounds are ready, so the face and the sound hit together.
        unlock();
        await Promise.race([whenLoaded(["impact", "moan"]), new Promise((r) => window.setTimeout(r, 1200))]);
        await new Promise((r) => window.setTimeout(r, 250));
        if (document.visibilityState !== "visible") return setGlimpse("off");
        setGlimpse("show");
        cue.glimpse();
        window.clearTimeout(hide);
        hide = window.setTimeout(() => setGlimpse("off"), 950);
      } else setGlimpse("off");
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      document.title = original.title;
      if (icon && original.icon) icon.href = original.icon;
    };
  }, [enabled]);

  // 13. Footsteps behind you, now and then.
  React.useEffect(() => {
    if (!enabled) return;
    let t = 0;
    const next = () => {
      t = window.setTimeout(() => {
        if (document.visibilityState === "visible" && !busy()) cue.footstepsPast();
        next();
      }, 150_000 + Math.random() * 120_000);
    };
    next();
    return () => window.clearTimeout(t);
  }, [enabled]);

  // 14. Rest on a button too long and someone breathes in your ear.
  React.useEffect(() => {
    if (!enabled) return;
    let t = 0;
    let last = 0;
    const arm = (e: PointerEvent) => {
      window.clearTimeout(t);
      const onButton = (e.target as Element | null)?.closest?.("button, a");
      if (!onButton) return;
      t = window.setTimeout(() => {
        if (Date.now() - last < 120_000 || busy()) return;
        last = Date.now();
        cue.breathe();
      }, 6500);
    };
    window.addEventListener("pointermove", arm, { passive: true });
    return () => {
      window.removeEventListener("pointermove", arm);
      window.clearTimeout(t);
    };
  }, [enabled]);

  // 17. A heading says something it should not, for a blink.
  React.useEffect(() => {
    if (!enabled) return;
    let t = 0;
    const words = ["I SEE YOU", "GET OUT", "IT'S BEHIND YOU", "STAY"];
    const next = () => {
      t = window.setTimeout(() => {
        const heads = [...document.querySelectorAll<HTMLElement>("main h1, main h2")].filter((h) => {
          const r = h.getBoundingClientRect();
          return r.top > 0 && r.bottom < window.innerHeight && h.textContent?.trim();
        });
        const h = heads[Math.floor(Math.random() * heads.length)];
        if (h && document.visibilityState === "visible" && !busy()) {
          h.dataset.glitch = words[Math.floor(Math.random() * words.length)];
          window.setTimeout(() => delete h.dataset.glitch, 160);
          window.setTimeout(() => (h.dataset.glitch = h.dataset.glitch ?? words[0]), 260);
          window.setTimeout(() => delete h.dataset.glitch, 330);
        }
        next();
      }, 120_000 + Math.random() * 90_000);
    };
    next();
    return () => window.clearTimeout(t);
  }, [enabled]);

  return (
    <>
      {glimpse !== "off" && (
        <div aria-hidden className="mood-glimpse" data-state={glimpse} data-testid={glimpse === "show" ? "mood-glimpse" : undefined}>
          <Apparition width={260} height={300} className="h-full w-full" />
        </div>
      )}
      {lightsOut && <div aria-hidden className="mood-lights-out" style={{ "--x": `${lantern.x}px`, "--y": `${lantern.y}px` } as React.CSSProperties} data-testid="lights-out" />}
    </>
  );
}
