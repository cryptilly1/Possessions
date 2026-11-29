"use client";

import * as React from "react";
import { useHouse } from "@/lib/repo/house-provider";
import { useUi } from "@/lib/ui-store";
import { GhostTour } from "./ghost-tour";
import { NameHouseDialog } from "./name-house";

/** Runs the first-run journey in order: name the House, make a first summon, then meet the ghost. */
export function OnboardingHost() {
  const { snapshot } = useHouse();
  const startTour = useUi((s) => s.startTour);
  const c = snapshot.house.crossing;
  const ready = c.houseNamed && !c.ghostTourSeen && (c.firstSummon || snapshot.possessions.length > 0);
  const started = React.useRef(false);

  React.useEffect(() => {
    if (ready && !started.current) {
      started.current = true;
      startTour();
    }
  }, [ready, startTour]);

  return (
    <>
      <NameHouseDialog />
      <GhostTour />
    </>
  );
}
