"use client";

import * as React from "react";
import { ownedObjects } from "@/lib/curses/cpsc";
import { useHouse } from "@/lib/repo/house-provider";
import { useCurseScan } from "./curse-scanner";

/**
 * "Recall match found -> raise a curse." Watches the objects that have a brand and model and scans
 * quietly when that set changes. Each signature is scanned once per browser session.
 */
export function AutoCurseScan() {
  const { snapshot } = useHouse();
  const { scan } = useCurseScan();
  const signature = ownedObjects(snapshot.possessions)
    .filter((o) => o.brand && o.model)
    .map((o) => `${o.id}:${o.brand}:${o.model}`)
    .sort()
    .join("|");
  const scanRef = React.useRef(scan);
  React.useEffect(() => {
    scanRef.current = scan;
  });

  React.useEffect(() => {
    if (!signature) return;
    const key = `possession.scanned.${signature}`;
    if (sessionStorage.getItem(key)) return;
    const t = setTimeout(() => {
      sessionStorage.setItem(key, "1");
      void scanRef.current({ quiet: true });
    }, 1500);
    return () => clearTimeout(t);
  }, [signature]);

  return null;
}
