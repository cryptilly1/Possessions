"use client";

import { useTheme } from "next-themes";
import * as React from "react";
import { Button } from "@/components/ui/button";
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
      <Row label="Motion" hint="Creatures, flames and the cauldron follow your device setting.">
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
