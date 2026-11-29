"use client";

import * as React from "react";
import { Creature } from "@/components/art/creature";
import { Field, NativeSelect } from "@/components/shared/field";
import { CURRENCIES } from "@/components/sanctum/profile";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { PlanId } from "@/lib/domain/types";
import { PLANS } from "@/lib/engine";
import { useHouse } from "@/lib/repo/house-provider";
import { cn } from "@/lib/utils";

/** First run: name the House, pick a currency and a plan. Checkout is skipped in demos. */
export function NameHouseDialog() {
  const { snapshot, apply } = useHouse();
  const house = snapshot.house;
  const open = !house.crossing.houseNamed;
  const [name, setName] = React.useState(house.name === "My House" ? "" : house.name);
  const [currency, setCurrency] = React.useState(house.currency);
  const [plan, setPlan] = React.useState<PlanId>(house.plan);
  const [error, setError] = React.useState<string | null>(null);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError("Give your House a name, or skip for now.");
    await apply({ type: "house.update", patch: { name: name.trim().slice(0, 60), currency, plan, crossing: { ...house.crossing, houseNamed: true } } });
  };
  const skip = () => apply({ type: "house.update", patch: { crossing: { ...house.crossing, houseNamed: true } } });

  return (
    <Dialog open={open} onOpenChange={(o) => !o && void skip()}>
      <DialogContent className="sm:max-w-md" data-testid="name-house">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <Creature kind="specter" state="calm" className="size-14" />
            <div>
              <DialogTitle className="font-display text-xl tracking-wide">Welcome to your House</DialogTitle>
              <DialogDescription>Everything you own and pay for will live here. Start by naming it.</DialogDescription>
            </div>
          </div>
        </DialogHeader>
        <form onSubmit={save} className="space-y-4" noValidate>
          <Field label="House name" htmlFor="n-name" error={error ?? undefined}>
            <Input id="n-name" autoFocus placeholder="The Hollow House" value={name} onChange={(e) => (setName(e.target.value), setError(null))} maxLength={60} />
          </Field>
          <Field label="Currency" htmlFor="n-cur">
            <NativeSelect id="n-cur" value={currency} onChange={(e) => setCurrency(e.target.value)}>
              {CURRENCIES.map(([code, label]) => (
                <option key={code} value={code}>
                  {code} · {label}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <div role="radiogroup" aria-label="Plan" className="grid grid-cols-2 gap-2">
            {(["basic", "pro"] as const).map((id) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={plan === id}
                onClick={() => setPlan(id)}
                className={cn("rounded-lg border p-3 text-left text-sm transition", plan === id ? "border-blood bg-blood/10" : "border-border hover:bg-accent")}
              >
                <span className="block font-display tracking-wide">{PLANS[id].label}</span>
                <span className="block text-xs text-muted-foreground">{PLANS[id].highlights.slice(0, 2).join(" · ")}</span>
              </button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">No payment is taken. You can change this any time in Sanctum.</p>
          <div className="flex justify-between">
            <Button type="button" variant="ghost" onClick={() => void skip()}>
              Skip for now
            </Button>
            <Button type="submit">Open the House</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
