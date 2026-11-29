"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import * as React from "react";
import { Swords } from "lucide-react";
import { AlertsPanel } from "@/components/dungeon/alerts-panel";
import { EvidenceRoom } from "@/components/dungeon/evidence-room";
import { FeedingRoom } from "@/components/dungeon/feeding-room";
import { GraveyardRoom } from "@/components/dungeon/graveyard-room";
import { VitalityStrip } from "@/components/dungeon/vitality-strip";
import { PageHeader } from "@/components/shared/page-header";
import { buttonVariants } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useIntel } from "@/lib/repo/house-provider";
import { cn } from "@/lib/utils";

type Section = "alerts" | "feeding" | "evidence" | "graveyard";
const SECTIONS: Section[] = ["alerts", "feeding", "evidence", "graveyard"];

function Dungeon() {
  const params = useSearchParams();
  const router = useRouter();
  const { alerts, summary } = useIntel();
  const requested = params.get("room") as Section | null;
  const section: Section = requested && SECTIONS.includes(requested) ? requested : "alerts";

  // Deep links like /dungeon?room=feeding#feeder_adobe need the room to render before we can scroll to the card.
  React.useEffect(() => {
    const id = window.location.hash.slice(1);
    if (!id) return;
    const t = setTimeout(() => document.getElementById(decodeURIComponent(id))?.scrollIntoView({ behavior: "smooth", block: "center" }), 150);
    return () => clearTimeout(t);
  }, [section]);

  return (
    <>
      <PageHeader
        kicker="Intelligence center"
        title="The Dungeon"
        description="Not a dashboard. This is where the House is investigated, one room at a time, until you have a verdict."
        actions={
          <Link href="/dungeon/rites" className={cn(buttonVariants({ variant: "outline" }))}>
            <Swords /> Rites board
          </Link>
        }
      />

      <VitalityStrip />

      <Tabs value={section} onValueChange={(v) => router.replace(`/dungeon?room=${v}`, { scroll: false })} className="mb-4">
        <TabsList className="flex-wrap">
          <TabsTrigger value="alerts">
            Alerts
            {alerts.length > 0 && (
              <span className={cn("ml-1.5 rounded-full px-1.5 text-[0.65rem] font-semibold", summary.severe ? "bg-blood text-primary-foreground" : "bg-muted text-muted-foreground")}>
                {alerts.length}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger value="feeding">Feeding Room</TabsTrigger>
          <TabsTrigger value="evidence">Evidence Room</TabsTrigger>
          <TabsTrigger value="graveyard">Graveyard</TabsTrigger>
        </TabsList>
      </Tabs>

      {section === "alerts" && <AlertsPanel />}
      {section === "feeding" && <FeedingRoom />}
      {section === "evidence" && <EvidenceRoom />}
      {section === "graveyard" && <GraveyardRoom />}
    </>
  );
}

export default function DungeonPage() {
  return (
    <React.Suspense fallback={null}>
      <Dungeon />
    </React.Suspense>
  );
}
