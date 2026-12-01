"use client";

import dynamic from "next/dynamic";
import * as React from "react";
import { SceneBoundary } from "@/components/three/SceneBoundary";
import { detectWebGL } from "@/lib/three/webgl";
import type { EntranceStage } from "./entrance-scene";

const EntranceScene = dynamic(() => import("./entrance-scene"), { ssr: false, loading: () => null });

const subscribeNoop = () => () => {};
let webglCache: boolean | null = null;
const hasWebGL = () => (webglCache ??= detectWebGL());

/**
 * The 3D walk when the browser can draw it; otherwise `fallback` (the painted night scene).
 * `onArrive` fires when the camera is through the door, or straight away when 3D is unavailable.
 */
export function EntranceBackdrop({
  stage,
  reducedMotion,
  onArrive,
  onBack,
  fallback,
}: {
  stage: EntranceStage;
  reducedMotion: boolean;
  onArrive: () => void;
  /** The reverse walk reached the gate. */
  onBack?: () => void;
  fallback: React.ReactNode;
}) {
  const webgl = React.useSyncExternalStore(subscribeNoop, hasWebGL, () => false);
  const [failed, setFailed] = React.useState(false);
  const use3d = webgl && !failed;

  // Without 3D there is no walk to wait for.
  React.useEffect(() => {
    if (!use3d && stage === "walking") {
      const t = window.setTimeout(onArrive, 600);
      return () => window.clearTimeout(t);
    }
    if (!use3d && stage === "returning" && onBack) {
      const t = window.setTimeout(onBack, 600);
      return () => window.clearTimeout(t);
    }
  }, [use3d, stage, onArrive, onBack]);

  if (!use3d) return <>{fallback}</>;
  return (
    <div className="absolute inset-0" data-testid="entrance-3d" data-stage={stage}>
      <SceneBoundary onError={() => setFailed(true)}>
        <EntranceScene stage={stage} reducedMotion={reducedMotion} onArrive={onArrive} onBack={onBack} />
      </SceneBoundary>
    </div>
  );
}
