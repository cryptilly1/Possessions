"use client";
import { DoorOpen } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Leave by the front door: the walk in, played backwards, back out to the gate. */
export function StepOutside({ onClick }: { onClick: () => void }) {
  return (
    <Button type="button" variant="ghost" size="sm" className="w-full text-muted-foreground" data-testid="step-outside" onClick={onClick}>
      <DoorOpen /> Step outside
    </Button>
  );
}
