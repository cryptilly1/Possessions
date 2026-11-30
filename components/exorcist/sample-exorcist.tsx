"use client";
import { usePathname } from "next/navigation";
import * as React from "react";
import { exorcistWindowName, loadExorcist } from "@/lib/exorcist/agent";
import { askHouseToComeForward, currentPageJob, loadPageState, postPageResult, savePageState } from "@/lib/exorcist/page-channel";

/**
 * Without the extension, the House can still send the Exorcist into the sample store, because the store
 * lives on this same site. It runs only in the tab the House opened for that job.
 */
export function SampleExorcist() {
  const pathname = usePathname();
  React.useEffect(() => {
    const job = currentPageJob();
    if (!job || window.name !== exorcistWindowName(job.id)) return;
    let live = true;
    void loadExorcist().then((agent) => {
      if (!live) return;
      agent.summon({ job, state: loadPageState(), transport: { save: savePageState, finish: postPageResult, home: askHouseToComeForward } });
    });
    return () => {
      live = false;
    };
  }, [pathname]);
  return null;
}
