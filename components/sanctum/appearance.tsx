"use client";

import { useTheme } from "next-themes";
import * as React from "react";
import { Button } from "@/components/ui/button";
import { FRIGHT_LEVELS, useHaunt, type FrightLevel } from "@/lib/haunt/store";
import { cn } from "@/lib/utils";
import { Row, Section } from "./section";

export function AppearanceSection() {
  const { theme, setTheme } = useTheme();
  const reduced = React.useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia("(prefers-reduced-motion: reduce)");
      m.addEventListener("change", cb);
      return () => m.removeEventListener("change", cb);
    },
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => false,
  );
  const mounted = React.useSyncExternalStore(() => () => {}, () => true, () => false);
  const level = useHaunt((s) => s.level);
  const setLevel = useHaunt((s) => s.setLevel);
  const burst = useHaunt((s) => s.burst);
  const replayApproach = useHaunt((s) => s.replayApproach);
  const jumpscare = useHaunt((s) => s.jumpscare);
  const sound = useHaunt((s) => s.sound);
  const setSound = useHaunt((s) => s.setSound);
  const wind = useHaunt((s) => s.wind);
  const setWind = useHaunt((s) => s.setWind);
  const LEVEL_HINT: Record<FrightLevel, string> = {
    calm: "No bats, no approach scene, no startles.",
    haunted: "Bats now and then, and the walk up to the House.",
    terrifying: "More bats, more often, every time a room opens.",
  };

  return (
    <Section title="Appearance">
      <Row label="Theme" hint="Night is the native habitat. Daylight is parchment.">
        <div className="flex rounded-lg border border-border p-0.5" role="radiogroup" aria-label="Theme">
          {[
            ["dark", "Night"],
            ["light", "Daylight"],
          ].map(([v, label]) => (
            <Button key={v} size="sm" variant="ghost" role="radio" aria-checked={mounted && theme === v} onClick={() => setTheme(v)} className={cn(mounted && theme === v && "bg-secondary")}>
              {label}
            </Button>
          ))}
        </div>
      </Row>
      <Row label="Fright level" hint={LEVEL_HINT[level]}>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg border border-border p-0.5" role="radiogroup" aria-label="Fright level">
            {FRIGHT_LEVELS.map((v) => (
              <Button key={v} size="sm" variant="ghost" role="radio" aria-checked={mounted && level === v} onClick={() => setLevel(v)} className={cn("capitalize", mounted && level === v && "bg-secondary")}>
                {v}
              </Button>
            ))}
          </div>
          <Button
            size="sm"
            variant="outline"
            disabled={reduced || level === "calm"}
            onClick={() =>
              jumpscare(
                { reason: "test", title: "Got you.", body: "That is the worst it gets. Real scares only come from real things: a recall on something you own, or a House left alone too long.", action: { label: "Fair enough" } },
                { force: true },
              )
            }
          >
            Scare me
          </Button>
          <Button size="sm" variant="ghost" disabled={reduced || level === "calm"} onClick={() => burst("scare", { force: true })}>
            Release the bats
          </Button>
        </div>
      </Row>
      <Row label="Welcome scene" hint="The walk up to the House plays the first time you open the app.">
        <Button size="sm" variant="outline" onClick={replayApproach}>
          Replay the approach
        </Button>
      </Row>
      <Row label="Motion" hint="Creatures, flames, bats and the cauldron follow your device setting. Reduced motion turns every scare off.">
        <span className="text-sm text-muted-foreground" data-testid="motion-state">
          {reduced ? "Reduced motion is on" : "Full motion"}
        </span>
      </Row>
      <Row label="All sound" hint="Every sound in the House: wind, owls, bats, whispers and the occasional scream. Recordings are CC0 from BigSoundBank.">
        <div className="flex rounded-lg border border-border p-0.5" role="radiogroup" aria-label="All sound">
          {([
            [true, "On"],
            [false, "Off"],
          ] as const).map(([v, label]) => (
            <Button key={label} size="sm" variant="ghost" role="radio" aria-checked={mounted && sound === v} onClick={() => setSound(v)} className={cn(mounted && sound === v && "bg-secondary")}>
              {label}
            </Button>
          ))}
        </div>
      </Row>
      <Row label="Wind" hint="Only the wind that blows behind the House. Bats, whispers and scares follow the fright level. Also in the header.">
        <div className="flex rounded-lg border border-border p-0.5" role="radiogroup" aria-label="Wind">
          {(["off", "low", "medium", "high"] as const).map((l) => (
            <Button key={l} size="sm" variant="ghost" role="radio" aria-checked={mounted && wind === l} disabled={!sound} onClick={() => setWind(l)} className={cn("capitalize", mounted && wind === l && "bg-secondary")}>
              {l}
            </Button>
          ))}
        </div>
      </Row>
    </Section>
  );
}
