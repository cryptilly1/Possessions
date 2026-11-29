"use client";

import { Field, NativeSelect } from "@/components/shared/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { PossessionKind } from "@/lib/domain/types";
import type { SummonValues } from "@/lib/summon";

/** The fields of the summon form. Shared by Quick Summon and the Cauldron's review step. */
export function SummonFields({
  kind,
  values,
  errors,
  set,
  currency,
  autoFocus = true,
}: {
  kind: PossessionKind;
  values: SummonValues;
  errors: Partial<Record<keyof SummonValues, string>>;
  set: <K extends keyof SummonValues>(key: K, value: SummonValues[K]) => void;
  currency: string;
  autoFocus?: boolean;
}) {
  const house = { currency };
  return (
    <>
    <Field label="Name" htmlFor="s-name" error={errors.name}>
      <Input id="s-name" autoFocus={autoFocus} value={values.name} onChange={(e) => set("name", e.target.value)} aria-invalid={!!errors.name} />
    </Field>

    {kind === "feeder" && (
      <>
        <div className="grid grid-cols-2 gap-3">
          <Field label={`Cost (${house.currency})`} htmlFor="s-amount" error={errors.amount}>
            <Input id="s-amount" inputMode="decimal" placeholder="12.99" value={values.amount} onChange={(e) => set("amount", e.target.value)} aria-invalid={!!errors.amount} />
          </Field>
          <Field label="Billed" htmlFor="s-cycle">
            <NativeSelect id="s-cycle" value={values.cycle} onChange={(e) => set("cycle", e.target.value as SummonValues["cycle"])}>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
              <option value="quarterly">Quarterly</option>
              <option value="yearly">Yearly</option>
            </NativeSelect>
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Started feeding" htmlFor="s-started" error={errors.startedAt}>
            <Input id="s-started" type="date" value={values.startedAt} onChange={(e) => set("startedAt", e.target.value)} />
          </Field>
          <Field label="Next renewal" htmlFor="s-renewal" error={errors.nextRenewalAt}>
            <Input id="s-renewal" type="date" value={values.nextRenewalAt} onChange={(e) => set("nextRenewalAt", e.target.value)} />
          </Field>
        </div>
        <Field label="Last meaningful use" htmlFor="s-used" error={errors.lastUsedAt} hint="Leave empty if you never use it. That is how dormant feeders are found.">
          <Input id="s-used" type="date" value={values.lastUsedAt} onChange={(e) => set("lastUsedAt", e.target.value)} />
        </Field>
        <Field label="Cancel page" htmlFor="s-cancel" error={errors.cancelUrl}>
          <Input id="s-cancel" type="url" placeholder="https://" value={values.cancelUrl} onChange={(e) => set("cancelUrl", e.target.value)} />
        </Field>
      </>
    )}

    {kind === "ward" && (
      <>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Brand" htmlFor="s-brand">
            <Input id="s-brand" value={values.brand} onChange={(e) => set("brand", e.target.value)} />
          </Field>
          <Field label="Model" htmlFor="s-model" hint="Used to match product recalls.">
            <Input id="s-model" value={values.model} onChange={(e) => set("model", e.target.value)} />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Provider" htmlFor="s-provider">
            <Input id="s-provider" value={values.provider} onChange={(e) => set("provider", e.target.value)} />
          </Field>
          <Field label="Serial number" htmlFor="s-serial">
            <Input id="s-serial" value={values.serial} onChange={(e) => set("serial", e.target.value)} />
          </Field>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Coverage began" htmlFor="s-starts" error={errors.startsAt}>
            <Input id="s-starts" type="date" value={values.startsAt} onChange={(e) => set("startsAt", e.target.value)} />
          </Field>
          <Field label="Months" htmlFor="s-months" error={errors.durationMonths}>
            <Input id="s-months" inputMode="numeric" value={values.durationMonths} onChange={(e) => set("durationMonths", e.target.value)} disabled={!!values.expiresAt} />
          </Field>
          <Field label="Or expires on" htmlFor="s-expires" error={errors.expiresAt}>
            <Input id="s-expires" type="date" value={values.expiresAt} onChange={(e) => set("expiresAt", e.target.value)} />
          </Field>
        </div>
      </>
    )}

    {kind === "license" && (
      <>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Holder" htmlFor="s-holder">
            <Input id="s-holder" value={values.holder} onChange={(e) => set("holder", e.target.value)} />
          </Field>
          <Field label="Number" htmlFor="s-number">
            <Input id="s-number" value={values.number} onChange={(e) => set("number", e.target.value)} />
          </Field>
        </div>
        <Field label="Expires on" htmlFor="s-expires" error={errors.expiresAt}>
          <Input id="s-expires" type="date" value={values.expiresAt} onChange={(e) => set("expiresAt", e.target.value)} />
        </Field>
      </>
    )}

    {kind === "relic" && (
      <Field label="Expires on" htmlFor="s-expires" error={errors.expiresAt} hint="Optional.">
        <Input id="s-expires" type="date" value={values.expiresAt} onChange={(e) => set("expiresAt", e.target.value)} />
      </Field>
    )}

    <Field label="Notes" htmlFor="s-notes">
      <Textarea id="s-notes" rows={2} value={values.notes} onChange={(e) => set("notes", e.target.value)} className="resize-none" />
    </Field>

    </>
  );
}
