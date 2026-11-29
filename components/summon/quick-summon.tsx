"use client";

import * as React from "react";
import { ArrowLeft, ScrollText } from "lucide-react";
import { toast } from "sonner";
import { Creature, type CreatureKind } from "@/components/art/creature";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { SummonFields } from "./summon-fields";
import type { Possession, PossessionKind } from "@/lib/domain/types";
import { useHouseContext } from "@/lib/repo/house-provider";
import {
  applyPreset,
  buildPatch,
  buildPossession,
  emptyValues,
  presetsFor,
  SUBTYPES,
  valuesFromPossession,
  type Preset,
  type SummonValues,
} from "@/lib/summon";
import { useUi } from "@/lib/ui-store";

type Step = "type" | "subtype" | "popular" | "form";

const TYPES: { kind: PossessionKind; label: string; blurb: string; creature: CreatureKind }[] = [
  { kind: "feeder", label: "Feeder", blurb: "A subscription or recurring payment", creature: "vampire" },
  { kind: "ward", label: "Ward", blurb: "A warranty or coverage on something you own", creature: "sentinel" },
  { kind: "license", label: "License / Seal", blurb: "Passport, permit, visa or license", creature: "seal" },
  { kind: "relic", label: "Relic / Document", blurb: "Insurance, contract, certificate or tax paper", creature: "relic" },
];

export function QuickSummon() {
  const { summonOpen, summonPreset, closeSummon } = useUi();
  return (
    <Dialog open={summonOpen} onOpenChange={(o) => !o && closeSummon()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
        {/* Remount per opening so the wizard always starts fresh. */}
        {summonOpen && <SummonWizard key={summonPreset?.editId ?? summonPreset?.kind ?? "new"} />}
      </DialogContent>
    </Dialog>
  );
}

function SummonWizard() {
  const { summonPreset, closeSummon, requestEvidencePick } = useUi();
  const { snapshot, apply, now } = useHouseContext();
  const house = snapshot!.house;
  const editing: Possession | undefined = summonPreset?.editId
    ? snapshot!.possessions.find((p) => p.id === summonPreset.editId)
    : undefined;

  const [kind, setKind] = React.useState<PossessionKind | null>(editing?.kind ?? summonPreset?.kind ?? null);
  const [subtype, setSubtype] = React.useState<string | null>(editing?.subtype ?? null);
  const [step, setStep] = React.useState<Step>(editing ? "form" : summonPreset?.kind ? "subtype" : "type");
  const [values, setValues] = React.useState<SummonValues>(() => (editing ? valuesFromPossession(editing) : emptyValues(now)));
  const [errors, setErrors] = React.useState<Partial<Record<keyof SummonValues, string>>>({});
  const [saving, setSaving] = React.useState(false);

  const set = <K extends keyof SummonValues>(key: K, value: SummonValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const back = () => {
    if (step === "form") setStep(kind && subtype && presetsFor(kind, subtype).length ? "popular" : "subtype");
    else if (step === "popular") setStep("subtype");
    else if (step === "subtype") setStep("type");
  };

  const chooseSubtype = (value: string) => {
    setSubtype(value);
    setStep(kind && presetsFor(kind, value).length ? "popular" : "form");
  };

  const choosePreset = (preset: Preset | null) => {
    if (preset) setValues((v) => applyPreset(v, preset));
    setStep("form");
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kind || !subtype) return;
    setSaving(true);
    try {
      if (editing) {
        const built = buildPatch(editing, values, house.currency);
        if (!built.ok) return setErrors(built.errors);
        const r = await apply({ type: "possession.update", id: editing.id, patch: built.value });
        if (r.ok) {
          toast.success(`${values.name} updated`);
          closeSummon();
        }
      } else {
        const built = buildPossession(kind, subtype, values, house.currency);
        if (!built.ok) return setErrors(built.errors);
        const r = await apply({ type: "possession.create", input: built.value });
        if (r.ok) {
          toast.success(`${values.name} summoned`, { description: "It now lives in the House." });
          closeSummon();
        }
      }
    } finally {
      setSaving(false);
    }
  };

  const title = editing ? `Edit ${editing.name}` : step === "type" ? "Summon something" : "Quick Summon";

  return (
    <>
      <DialogHeader>
        <DialogTitle className="font-display tracking-wide">{title}</DialogTitle>
        <DialogDescription>
          {step === "type" && "What are you bringing into the House?"}
          {step === "subtype" && "What kind of thing is it?"}
          {step === "popular" && "Pick a popular one, or start from scratch."}
          {step === "form" && "Fill in what you know. You can change it later."}
        </DialogDescription>
      </DialogHeader>

      {step !== "type" && !editing && (
        <Button variant="ghost" size="sm" className="-mt-1 w-fit" onClick={back}>
          <ArrowLeft /> Back
        </Button>
      )}

      {step === "type" && (
        <Button
          type="button"
          variant="outline"
          className="h-auto justify-start gap-3 border-dashed py-3"
          onClick={() => {
            closeSummon();
            requestEvidencePick();
          }}
        >
          <ScrollText className="size-5 text-ecto" />
          <span className="text-left">
            <span className="block font-display tracking-wide">Read a receipt instead</span>
            <span className="block text-xs font-normal text-muted-foreground">Drop a receipt, invoice or warranty into the cauldron and it fills the form for you.</span>
          </span>
        </Button>
      )}

      {step === "type" && (
        <div className="grid gap-2 sm:grid-cols-2">
          {TYPES.map((t) => (
            <button
              key={t.kind}
              type="button"
              onClick={() => {
                setKind(t.kind);
                setStep("subtype");
              }}
              className="flex items-center gap-3 rounded-lg border border-border bg-card p-3 text-left transition hover:border-blood/60 hover:bg-accent focus-visible:outline-2"
            >
              <Creature kind={t.creature} animate={false} className="size-11" />
              <span>
                <span className="block font-display tracking-wide">{t.label}</span>
                <span className="block text-xs text-muted-foreground">{t.blurb}</span>
              </span>
            </button>
          ))}
        </div>
      )}

      {step === "subtype" && kind && (
        <div className="flex flex-wrap gap-2">
          {SUBTYPES[kind].map((s) => (
            <Button key={s.value} variant="outline" onClick={() => chooseSubtype(s.value)}>
              {s.label}
            </Button>
          ))}
        </div>
      )}

      {step === "popular" && kind && subtype && (
        <div className="grid gap-2 sm:grid-cols-2">
          {presetsFor(kind, subtype).map((p) => (
            <Button key={p.name} variant="outline" className="h-auto justify-between py-2" onClick={() => choosePreset(p)}>
              <span>{p.name}</span>
              {p.amount && <span className="text-xs text-muted-foreground">~${p.amount}</span>}
            </Button>
          ))}
          <Button variant="secondary" className="sm:col-span-2" onClick={() => choosePreset(null)}>
            Something else
          </Button>
        </div>
      )}

      {step === "form" && kind && subtype && (
        <form onSubmit={submit} className="space-y-3" noValidate>
          <SummonFields kind={kind} values={values} errors={errors} set={set} currency={house.currency} />

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="ghost" onClick={closeSummon}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {editing ? "Save changes" : "Summon"}
            </Button>
          </div>
        </form>
      )}
    </>
  );
}
