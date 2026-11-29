"use client";

import { Button } from "@/components/ui/button";
import { useHouse } from "@/lib/repo/house-provider";
import { cn } from "@/lib/utils";
import { Section } from "./section";

const OFFSETS = [1, 3, 7, 14, 30];

export function NotificationsSection() {
  const { snapshot, apply } = useHouse();
  const { settings } = snapshot.house;
  const active = new Set(settings.ritualDefaults);

  const toggle = (d: number) => {
    const next = new Set(active);
    if (next.has(d)) next.delete(d);
    else next.add(d);
    if (next.size === 0) return; // at least one omen, or rituals would never fire
    return apply({ type: "house.update", patch: { settings: { ...settings, ritualDefaults: [...next].sort((a, b) => a - b) } } });
  };

  return (
    <Section title="Notifications" description="How early the House warns you before a renewal, expiry or deadline.">
      <div>
        <p className="mb-2 text-sm font-medium">Ritual defaults, in days before</p>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Days before a deadline">
          {OFFSETS.map((d) => (
            <Button key={d} type="button" size="sm" variant="outline" aria-pressed={active.has(d)} onClick={() => void toggle(d)} className={cn(active.has(d) && "border-blood bg-blood/15")}>
              {d} day{d === 1 ? "" : "s"}
            </Button>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted-foreground">
          A ritual fires at the earliest chosen point that is still ahead. Keep at least one selected.
        </p>
      </div>
      <p className="text-xs text-muted-foreground">Rituals appear in the app, in Rituals and the Dungeon. Email reminders are not available yet.</p>
    </Section>
  );
}
