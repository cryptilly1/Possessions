"use client";

import Link from "next/link";
import * as React from "react";
import { ascend, blowAway, fallAsleep } from "@/lib/haunt/effects";
import { AlarmClockOff, ExternalLink, MessageCircleQuestion, RefreshCw, Check, X } from "lucide-react";
import { toast } from "sonner";
import { useCurseScan } from "@/components/curses/curse-scanner";
import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { snoozeUntil } from "@/lib/domain/ops";
import { formatMoney, type Alert, type AlertCategory } from "@/lib/engine";
import { useHouse, useIntel } from "@/lib/repo/house-provider";
import { useUi } from "@/lib/ui-store";
import { cn } from "@/lib/utils";

const CATEGORY_LABEL: Record<AlertCategory, string> = {
  haunts: "Haunts",
  safety: "Safety",
  savings: "Savings",
  coverage: "Coverage",
  policy: "Policy",
  compliance: "Compliance",
  usage: "Usage",
  other: "Other",
};

const SEV_TONE = {
  severe: "border-blood/50 [--tone:var(--blood)]",
  warn: "border-ember/40 [--tone:var(--ember)]",
  info: "border-spectre/40 [--tone:var(--spectre)]",
} as const;

export function AlertsPanel() {
  const { apply, now } = useHouse();
  const { alerts } = useIntel();
  const openConfessor = useUi((s) => s.openConfessor);
  const { scan, busy } = useCurseScan();
  const [cat, setCat] = React.useState<AlertCategory | "all">("all");

  const categories = [...new Set(alerts.map((a) => a.category))];
  const shown = cat === "all" ? alerts : alerts.filter((a) => a.category === cat);

  // Each choice has its own small ending: snoozed alerts fall asleep, resolved ones are laid to rest,
  // dismissed ones are blown away. Then the House records it.
  const set = async (a: Alert, state: "dismissed" | "snoozed" | "resolved", days?: number) => {
    const el = document.querySelector<HTMLElement>(`[data-testid="alert-${a.id}"]`);
    await (state === "snoozed" ? fallAsleep(el) : state === "resolved" ? ascend(el) : blowAway(el));
    const r = await apply({ type: "alert.setState", alertId: a.id, state, until: state === "snoozed" ? snoozeUntil(now, days ?? 3) : undefined });
    if (el?.isConnected) el.getAnimations().forEach((x) => x.cancel());
    return r;
  };

  const rescan = async () => {
    await apply({ type: "intel.sync" });
    await scan({ quiet: true });
    toast("The Dungeon has looked again.", { description: "Alerts, rites and recalls are up to date." });
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter alerts">
          <Button size="sm" variant={cat === "all" ? "secondary" : "outline"} onClick={() => setCat("all")}>
            All <span className="ml-1 tabular-nums text-muted-foreground">{alerts.length}</span>
          </Button>
          {categories.map((c) => (
            <Button key={c} size="sm" variant={cat === c ? "secondary" : "outline"} onClick={() => setCat(c)}>
              {CATEGORY_LABEL[c]}
              <span className="ml-1 tabular-nums text-muted-foreground">{alerts.filter((a) => a.category === c).length}</span>
            </Button>
          ))}
        </div>
        <Button size="sm" variant="outline" onClick={() => void rescan()} disabled={busy}>
          <RefreshCw className={cn(busy && "animate-spin")} /> Re-scan
        </Button>
      </div>

      {shown.length === 0 ? (
        <EmptyState creature="specter" title="All quiet" body="Nothing needs you right now. Dismissed and snoozed alerts return when their time is up." />
      ) : (
        <ul className="space-y-3">
          {shown.map((a) => (
            <li key={a.id}>
              <Card className={cn("border-l-4", SEV_TONE[a.severity], a.severity === "severe" && "blood-drip relative overflow-visible")} id={a.id} data-testid={`alert-${a.id}`}>
                {a.severity === "severe" && (
                  <span aria-hidden className="drips">
                    <span style={{ left: "12%", animationDelay: "0.4s" }} />
                    <span style={{ left: "37%", animationDelay: "2.1s" }} />
                    <span style={{ left: "71%", animationDelay: "1.2s" }} />
                  </span>
                )}
                <CardContent className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[0.65rem] font-semibold uppercase tracking-[0.22em]" style={{ color: "var(--tone)" }}>
                        {a.severity === "severe" ? "Severe" : a.severity === "warn" ? "Warning" : "Notice"} · {CATEGORY_LABEL[a.category]}
                      </p>
                      <h3 className="font-display text-base tracking-wide">{a.title}</h3>
                    </div>
                    {a.savingsMinor ? (
                      <p className="text-right font-display tabular-nums text-ecto">
                        {formatMoney(a.savingsMinor, a.currency ?? "USD")}
                        <span className="block text-[0.6rem] font-sans uppercase tracking-wider text-muted-foreground">a year</span>
                      </p>
                    ) : null}
                  </div>
                  <p className="text-sm text-muted-foreground">{a.body}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {a.href && (
                      <Link href={a.href}>
                        <Button size="sm" tabIndex={-1}>
                          Open
                        </Button>
                      </Link>
                    )}
                    {a.externalUrl && (
                      <a href={a.externalUrl} target="_blank" rel="noopener noreferrer">
                        <Button size="sm" variant="outline" tabIndex={-1}>
                          Official source <ExternalLink />
                        </Button>
                      </a>
                    )}
                    <Button size="sm" variant="outline" onClick={() => openConfessor(a.askPrompt)}>
                      <MessageCircleQuestion /> Ask the Confessor
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => void set(a, "snoozed", 3)} aria-label={`Snooze 3 days: ${a.title}`}>
                      <AlarmClockOff /> Snooze 3 days
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => void set(a, "resolved")} aria-label={`Resolve: ${a.title}`}>
                      <Check /> Resolve
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => void set(a, "dismissed")} aria-label={`Dismiss: ${a.title}`}>
                      <X /> Dismiss
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
