"use client";

import { CheckCircle2, Circle, FileText } from "lucide-react";
import * as React from "react";
import { Creature } from "@/components/art/creature";
import { OpenEvidence, useEvidenceLinks } from "@/components/evidence/open-evidence";
import { Card, CardContent } from "@/components/ui/card";
import type { Possession } from "@/lib/domain/types";
import { estimatedValueMinor, formatDate, formatMoney, wardStatus } from "@/lib/engine";
import { creatureFor, KIND_LABEL } from "@/lib/presentation";
import { useHouse } from "@/lib/repo/house-provider";
import { cn } from "@/lib/utils";

interface Link_ {
  label: string;
  detail?: string;
  found: boolean;
}

/** The chain of proof that lets the Dungeon decide which wards are real and which exorcisms are safe. */
function chainFor(p: Possession, now: Date, evidenceTitles: string[]): Link_[] {
  const receipt = evidenceTitles.find((t) => /receipt|invoice/i.test(t));
  const cert = evidenceTitles.find((t) => /warranty|cover|certificate|policy/i.test(t));
  if (p.kind === "feeder") {
    const hist = p.priceHistory.length;
    return [
      { label: "Receipt", detail: receipt, found: Boolean(receipt) },
      { label: "Feeder identified", detail: `${p.name}, since ${formatDate(p.startedAt)}`, found: true },
      { label: "Renewal history", detail: hist ? `${hist} price point${hist === 1 ? "" : "s"} on record` : undefined, found: hist > 0 },
      { label: "Cancel path", detail: p.cancelSteps?.[0] ?? p.cancelUrl, found: Boolean(p.cancelUrl || p.cancelSteps?.length) },
    ];
  }
  if (p.kind === "ward") {
    const value = estimatedValueMinor(p, now);
    return [
      { label: "Purchase receipt", detail: receipt, found: Boolean(receipt) },
      { label: "Manufacturer or extended warranty", detail: cert, found: Boolean(cert) },
      { label: "Serial number", detail: p.serial, found: Boolean(p.serial) },
      { label: "Model for recall checks", detail: p.model, found: Boolean(p.model) },
      { label: "Coverage", detail: wardStatus(p, now).message, found: wardStatus(p, now).state !== "expired" },
      {
        label: "Current value estimate",
        detail: value ? `${formatMoney(value, p.currency ?? "USD")} (straight-line estimate)` : undefined,
        found: value !== null,
      },
    ];
  }
  return [
    { label: "Document on file", detail: evidenceTitles[0], found: evidenceTitles.length > 0 },
    { label: "Expiry recorded", detail: p.expiresAt ? formatDate(p.expiresAt) : undefined, found: Boolean(p.expiresAt) },
  ];
}

export function EvidenceRoom() {
  const { snapshot, now } = useHouse();
  const objects = snapshot.possessions.filter((p) => p.status === "active");
  const [selectedId, setSelectedId] = React.useState<string | null>(null);
  const selected = objects.find((p) => p.id === selectedId) ?? objects.find((p) => p.kind === "ward") ?? objects[0];

  const evidence = selected ? snapshot.evidence.filter((e) => e.possessionId === selected.id || selected.evidenceIds.includes(e.id)) : [];
  const links = useEvidenceLinks(evidence);

  if (!selected) {
    return <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">Nothing to investigate. Summon a possession first.</p>;
  }

  const chain = chainFor(selected, now, evidence.map((e) => e.title));
  const c = creatureFor(selected, now, snapshot);
  const curse = snapshot.curses.find((x) => x.possessionId === selected.id && x.status === "active");

  return (
    <div className="grid gap-4 md:grid-cols-[16rem_1fr]">
      <ul className="space-y-1" aria-label="Objects">
        {objects.map((p) => {
          const pc = creatureFor(p, now, snapshot);
          return (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => setSelectedId(p.id)}
                aria-pressed={p.id === selected.id}
                className={cn(
                  "flex w-full items-center gap-2 rounded-md border px-2 py-1.5 text-left text-sm transition",
                  p.id === selected.id ? "border-blood/60 bg-accent" : "border-transparent hover:bg-accent/50",
                )}
              >
                <Creature kind={pc.kind} state={pc.state} className="size-7" animate={false} />
                <span className="truncate">{p.name}</span>
              </button>
            </li>
          );
        })}
      </ul>

      <Card data-testid="evidence-detail">
        <CardContent className="space-y-4">
          <div className="flex items-center gap-4">
            <Creature kind={c.kind} state={c.state} className="size-14" title={selected.name} />
            <div>
              <p className="text-[0.65rem] font-semibold uppercase tracking-[0.22em] text-muted-foreground">Object</p>
              <h3 className="font-display text-xl tracking-wide">{selected.name}</h3>
              <p className="text-xs text-muted-foreground">{KIND_LABEL[selected.kind]}</p>
            </div>
          </div>

          {curse && (
            <p className="rounded-md border border-spectre/50 bg-spectre/10 px-3 py-2 text-sm text-spectre">
              Cursed: {curse.hazard}
            </p>
          )}

          <div>
            <p className="mb-2 font-display text-sm tracking-[0.25em] text-muted-foreground">EVIDENCE FOUND</p>
            <ul className="space-y-2">
              {chain.map((l) => (
                <li key={l.label} className="flex items-start gap-2 text-sm">
                  {l.found ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-ecto" /> : <Circle className="mt-0.5 size-4 shrink-0 text-muted-foreground/60" />}
                  <span>
                    <span className={cn(!l.found && "text-muted-foreground")}>{l.label}</span>
                    {l.detail ? <span className="block text-xs text-muted-foreground">{l.detail}</span> : !l.found ? <span className="block text-xs text-ember">Missing</span> : null}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          {evidence.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Files</p>
              <ul className="space-y-1 text-sm">
                {evidence.map((e) => (
                  <li key={e.id} className="flex items-center gap-2">
                    <FileText className="size-4 text-muted-foreground" /> {e.title}
                    <span className="text-xs text-muted-foreground">{formatDate(e.uploadedAt)}</span>
                    <OpenEvidence evidence={e} link={links[e.id]} />
                  </li>
                ))}
              </ul>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
