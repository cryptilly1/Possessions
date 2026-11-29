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
          <Button size="sm" variant="outline" disabled={reduced || level === "calm"} onClick={() => burst("scare", { force: true })}>
            Scare me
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
      <Row label="Sound" hint="Possession plays no sound.">
        <span className="text-sm text-muted-foreground">Off</span>
      </Row>
    </Section>
  );
}
