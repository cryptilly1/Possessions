"use client";
import * as React from "react";
import { Flame } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { Feeder } from "@/lib/domain/types";
import { grimoireFor } from "@/lib/grimoire";
import { useHouse } from "@/lib/repo/house-provider";
import { useUi } from "@/lib/ui-store";

const SAMPLE = "Northwind Streaming";

/**
 * The live Exorcist needs a cancel flow to walk. The sample store has one full of the usual tricks,
 * so anyone can watch it work without the extension and without cancelling anything real.
 */
export function PracticeExorcism({ compact }: { compact?: boolean }) {
  const { snapshot, apply, now } = useHouse();
  const [busy, setBusy] = React.useState(false);

  const start = async () => {
    setBusy(true);
    try {
      let feeder = snapshot.possessions.find((p): p is Feeder => p.kind === "feeder" && p.status === "active" && p.name === SAMPLE);
      if (!feeder) {
        const page = grimoireFor(SAMPLE);
        const day = 86_400_000;
        const r = await apply({
          type: "possession.create",
          input: {
            kind: "feeder",
            subtype: "streaming",
            name: SAMPLE,
            brand: "Northwind",
            notes: "From the sample store. Nothing real is charged.",
            amountMinor: 1499,
            currency: snapshot.house.currency,
            cycle: "monthly",
            startedAt: new Date(now.getTime() - 120 * day).toISOString(),
            nextRenewalAt: new Date(now.getTime() + 21 * day).toISOString(),
            lastUsedAt: new Date(now.getTime() - 80 * day).toISOString(),
            usageChannels: ["web"],
            priceHistory: [],
            cancelUrl: page?.cancelUrl,
            cancelSteps: page?.steps,
          },
        });
        if (!r.ok) return;
        feeder = r.snapshot.possessions.find((p): p is Feeder => p.kind === "feeder" && p.status === "active" && p.name === SAMPLE);
      }
      if (feeder) useUi.getState().askExorcist(feeder.id);
    } finally {
      setBusy(false);
    }
  };

  const button = (
    <Button variant={compact ? "outline" : "destructive"} disabled={busy} onClick={() => void start()} data-testid="exorcist-practice">
      <Flame /> Practice on the sample store
    </Button>
  );
  if (compact) return button;

  return (
    <Card className="border-blood/30">
      <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-display tracking-wide">The live Exorcist</p>
          <p className="text-sm text-muted-foreground">
            It walks a cancel flow for you, names each dark pattern on screen, and waits for your click before the last step. Watch it on {SAMPLE}, a sample vendor that charges nothing.
          </p>
        </div>
        {button}
      </CardContent>
    </Card>
  );
}
