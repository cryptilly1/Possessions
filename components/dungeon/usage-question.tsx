"use client";

import * as React from "react";
import { Check, CircleSlash } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Feeder } from "@/lib/domain/types";
import { useHouse } from "@/lib/repo/house-provider";

/**
 * Shown when the House cannot tell whether a feeder is used. It asks, instead of guessing, because a desktop
 * app or a phone leaves no trace in a browser. The answer is recorded as the user's, not as an observation.
 */
export function UsageQuestion({ feeder }: { feeder: Feeder }) {
  const { apply } = useHouse();
  const [busy, setBusy] = React.useState(false);

  const answer = async (a: "used" | "unused") => {
    setBusy(true);
    try {
      await apply({ type: "usage.report", id: feeder.id, answer: a });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div role="group" aria-label={`Do you still use ${feeder.name}?`} className="flex flex-wrap items-center gap-2" data-testid={`usage-question-${feeder.id}`}>
      <span className="text-sm">Do you still use {feeder.name}?</span>
      <Button size="sm" variant="outline" disabled={busy} onClick={() => void answer("used")}>
        <Check /> I still use it
      </Button>
      <Button size="sm" variant="outline" disabled={busy} onClick={() => void answer("unused")}>
        <CircleSlash /> I haven&apos;t touched it
      </Button>
    </div>
  );
}
