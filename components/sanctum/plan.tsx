"use client";

import * as React from "react";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { PLANS, usage } from "@/lib/engine";
import type { PlanId } from "@/lib/domain/types";
import { useHouse } from "@/lib/repo/house-provider";
import { cn } from "@/lib/utils";
import { Section } from "./section";

const ORDER: PlanId[] = ["basic", "pro", "family", "org"];

function Meter({ label, used, limit }: { label: string; used: number; limit: number }) {
  const pct = Math.min(100, Math.round((used / limit) * 100));
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs">
        <span>{label}</span>
        <span className="tabular-nums text-muted-foreground" data-testid={`usage-${label.toLowerCase().replace(/\W+/g, "-")}`}>
          {used.toLocaleString("en-US")} of {limit.toLocaleString("en-US")}
        </span>
      </div>
      <Progress value={pct} aria-label={`${label}: ${used} of ${limit}`} className="flex-nowrap" />
    </div>
  );
}

export function PlanSection() {
  const { snapshot, apply, now } = useHouse();
  const current = snapshot.house.plan;
  const u = usage(snapshot, now);
  const [busy, setBusy] = React.useState<PlanId | null>(null);

  const choose = async (id: PlanId) => {
    setBusy(id);
    try {
      const r = await apply({ type: "house.update", patch: { plan: id } });
      if (r.ok) toast.success(`You are on ${PLANS[id].label}`, { description: "No payment is taken in this demo." });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      <Section title="Plan and usage" description="Limits are enforced for real. Choosing a plan is free here: no checkout in the demo.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Meter label="Imports this month" used={u.imports.used} limit={u.imports.limit} />
          <Meter label="Documents kept" used={u.documents.used} limit={u.documents.limit} />
        </div>
      </Section>

      <div className="grid gap-3 md:grid-cols-2" data-testid="plans">
        {ORDER.map((id) => {
          const p = PLANS[id];
          const isCurrent = id === current;
          return (
            <div key={id} className={cn("flex flex-col gap-3 rounded-xl border bg-card p-4", isCurrent ? "border-blood/60 glow-blood" : "border-border")} data-testid={`plan-${id}`}>
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg tracking-wide">{p.label}</h3>
                <div className="flex gap-1.5">
                  <Badge variant="outline" className="text-[0.62rem] uppercase tracking-wider">
                    {p.priceLabel}
                  </Badge>
                  {p.arriving && (
                    <Badge variant="outline" className="border-spectre/50 text-[0.62rem] uppercase tracking-wider text-spectre">
                      Arriving
                    </Badge>
                  )}
                </div>
              </div>
              <ul className="flex-1 space-y-1 text-sm">
                {p.highlights.map((h) => (
                  <li key={h} className="flex items-start gap-2">
                    <Check className="mt-0.5 size-4 shrink-0 text-ecto" /> {h}
                  </li>
                ))}
              </ul>
              {isCurrent ? (
                <p className="text-sm font-medium text-blood">Your plan</p>
              ) : p.arriving ? (
                <p className="text-xs text-muted-foreground">Shared Houses arrive after the personal House is solid.</p>
              ) : (
                <Button variant="outline" disabled={busy !== null} onClick={() => void choose(id)}>
                  Choose {p.label}
                </Button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
