"use client";

import * as React from "react";
import { toast } from "sonner";
import { Field, NativeSelect } from "@/components/shared/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useHouse } from "@/lib/repo/house-provider";
import { Section } from "./section";

export const CURRENCIES = [
  ["USD", "US dollar"],
  ["EUR", "Euro"],
  ["GBP", "British pound"],
  ["NGN", "Nigerian naira"],
  ["CAD", "Canadian dollar"],
  ["AUD", "Australian dollar"],
  ["INR", "Indian rupee"],
  ["ZAR", "South African rand"],
  ["KES", "Kenyan shilling"],
  ["GHS", "Ghanaian cedi"],
] as const;

export function ProfileSection() {
  const { snapshot, apply } = useHouse();
  const house = snapshot.house;
  const [name, setName] = React.useState(house.name);
  const [currency, setCurrency] = React.useState(house.currency);
  const [error, setError] = React.useState<string | null>(null);
  const foreign = snapshot.possessions.filter((p) => p.kind === "feeder" && p.currency !== currency).length;
  const dirty = name.trim() !== house.name || currency !== house.currency;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError("Give the House a name.");
    if (name.trim().length > 60) return setError("Keep the name under 60 characters.");
    setError(null);
    const r = await apply({ type: "house.update", patch: { name: name.trim(), currency, crossing: { ...house.crossing, houseNamed: true } } });
    if (r.ok) toast.success("House updated");
  };

  return (
    <Section title="Profile" description="How your House is named and what money it counts in.">
      <form onSubmit={save} className="grid max-w-md gap-4" noValidate>
        <Field label="House name" htmlFor="p-name" error={error ?? undefined}>
          <Input id="p-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={60} />
        </Field>
        <Field label="Currency" htmlFor="p-currency" hint="Totals and drain are shown in this currency.">
          <NativeSelect id="p-currency" value={currency} onChange={(e) => setCurrency(e.target.value)}>
            {CURRENCIES.map(([code, label]) => (
              <option key={code} value={code}>
                {code} · {label}
              </option>
            ))}
          </NativeSelect>
        </Field>
        {currency !== house.currency && snapshot.possessions.some((p) => p.kind === "feeder") && (
          <p role="note" className="rounded-md border border-ember/50 bg-ember/10 px-3 py-2 text-xs text-ember">
            Existing feeders keep the currency they were created in, and totals only add feeders in the House currency. Switch currency before adding your feeders when you can.
          </p>
        )}
        {foreign > 0 && currency === house.currency && (
          <p role="note" className="text-xs text-muted-foreground">
            {foreign} feeder{foreign === 1 ? " is" : "s are"} billed in another currency and left out of the drain total.
          </p>
        )}
        <div>
          <Button type="submit" disabled={!dirty}>
            Save
          </Button>
        </div>
      </form>
    </Section>
  );
}
