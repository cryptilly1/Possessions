"use client";

import Link from "next/link";
import { CheckCircle2, Circle } from "lucide-react";
import { PageHeader } from "@/components/shared/page-header";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { crossingProgress, crossingSteps } from "@/lib/engine";
import { useHouse } from "@/lib/repo/house-provider";
import { useUi } from "@/lib/ui-store";
import { cn } from "@/lib/utils";

export default function CrossingPage() {
  const { snapshot } = useHouse();
  const startTour = useUi((s) => s.startTour);
  const requestPick = useUi((s) => s.requestEvidencePick);
  const openSummon = useUi((s) => s.openSummon);
  const steps = crossingSteps(snapshot);
  const p = crossingProgress(snapshot);

  return (
    <>
      <PageHeader kicker="First-run checklist" title="The Crossing" description="Six steps to a House that watches for you. Steps that need a real connection stay open until the connection exists." />
      <Card className="mb-4">
        <CardContent className="space-y-2">
          <div className="flex justify-between text-sm">
            <span>{p.done === p.total ? "The crossing is complete." : "Your progress"}</span>
            <span className="tabular-nums text-muted-foreground" data-testid="crossing-progress">
              {p.done} of {p.total}
            </span>
          </div>
          <Progress value={(p.done / p.total) * 100} aria-label={`${p.done} of ${p.total} steps done`} className="flex-nowrap" />
        </CardContent>
      </Card>

      <ol className="grid gap-2" data-testid="crossing-steps">
        {steps.map((s) => (
          <li key={s.id}>
            <Card data-step={s.id} data-done={s.done}>
              <CardContent className="flex flex-wrap items-center gap-3">
                {s.done ? <CheckCircle2 className="size-5 text-ecto" /> : <Circle className="size-5 text-muted-foreground" />}
                <div className="min-w-0 flex-1">
                  <p className={cn("font-medium", s.done && "text-muted-foreground line-through")}>{s.label}</p>
                  <p className="text-xs text-muted-foreground">{s.detail}</p>
                </div>
                {!s.done && s.id === "summon" && <Button size="sm" onClick={() => openSummon()}>Summon</Button>}
                {!s.done && s.id === "evidence" && <Button size="sm" onClick={requestPick}>Read a document</Button>}
                {s.id === "tour" && <Button size="sm" variant="outline" onClick={startTour}>{s.done ? "Replay" : "Start"} the tour</Button>}
                {!s.done && s.href && s.id !== "evidence" && s.id !== "summon" && (
                  <Link href={s.href} className={buttonVariants({ size: "sm", variant: "outline" })}>
                    Open
                  </Link>
                )}
              </CardContent>
            </Card>
          </li>
        ))}
      </ol>
    </>
  );
}
