"use client";

import * as React from "react";
import { Apparition } from "@/components/haunt/apparition";
import { motionAllowed } from "@/lib/haunt/effects";

/**
 * A face just behind the glass, seen only while the Confessor is thinking. It uses the same apparition
 * as the jumpscare, held still at a distance and kept very faint. Renders only while visible.
 */
export function MirrorGhost({ on }: { on: boolean }) {
  const [visible, setVisible] = React.useState(false);

  // Stay mounted a little after it fades out, so the fade can finish.
  React.useEffect(() => {
    if (on) {
      if (!motionAllowed()) return;
      const t = window.setTimeout(() => setVisible(true), 0);
      return () => window.clearTimeout(t);
    }
    const t = window.setTimeout(() => setVisible(false), 1700);
    return () => window.clearTimeout(t);
  }, [on]);

  return (
    <div aria-hidden className="mirror-ghost" data-on={on && visible}>
      {visible && <Apparition />}
    </div>
  );
}
