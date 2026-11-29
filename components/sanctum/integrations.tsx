"use client";

import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { entitlementsOf } from "@/lib/engine";
import { useHouse } from "@/lib/repo/house-provider";
import { cn } from "@/lib/utils";
import { Row, Section } from "./section";

const Status = ({ on }: { on: boolean }) => (
  <Badge variant="outline" className={cn("text-[0.62rem] uppercase tracking-wider", on ? "border-ecto/50 text-ecto" : "text-muted-foreground")}>
    {on ? "Connected" : "Not connected"}
  </Badge>
);

export function IntegrationsSection() {
  const { snapshot } = useHouse();
  const c = snapshot.house.crossing;
  const e = entitlementsOf(snapshot);
  return (
    <Section title="Integrations" description="Where the House gets its evidence from. Nothing is marked connected unless a real connection exists.">
      <Row label="Séance (mailbox)" hint={e.autoSeance ? "Your plan includes automatic scans." : "Your plan scans when you ask. Pro scans automatically."}>
        <div className="flex items-center gap-2">
          <Status on={c.seanceConnected} />
          <Link href="/seance" className={buttonVariants({ variant: "outline", size: "sm" })}>
            Open
          </Link>
        </div>
      </Row>
      <Row label="Browser haunt extension" hint="Detects checkouts and subscription pages.">
        <div className="flex items-center gap-2">
          <Status on={c.extensionConnected} />
          <Link href="/extension" className={buttonVariants({ variant: "outline", size: "sm" })}>
            Open
          </Link>
        </div>
      </Row>
      <Row label="Recall checks" hint="Wards with a brand and model are matched against official CPSC recalls automatically.">
        <Badge variant="outline" className="border-ecto/50 text-[0.62rem] uppercase tracking-wider text-ecto">
          Active
        </Badge>
      </Row>
      <Row label="Autonomy" hint="How much agents may do without asking. High-risk rites always need you. More levels arrive with shared Houses.">
        <span className="rounded-md border border-border px-2.5 py-1 text-sm">Suggest only</span>
      </Row>
    </Section>
  );
}
