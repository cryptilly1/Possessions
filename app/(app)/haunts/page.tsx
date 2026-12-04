"use client";

import * as React from "react";
import { Eye } from "lucide-react";
import { toast } from "sonner";
import { Creature } from "@/components/art/creature";
import { HauntDrawer, SOURCE } from "@/components/haunts/haunt-drawer";
import { SummonFields } from "@/components/summon/summon-fields";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { Haunt } from "@/lib/domain/types";
import { formatDate, formatMoney } from "@/lib/engine";
import { useHouse } from "@/lib/repo/house-provider";
import { buildPossession, emptyValues, type SummonValues } from "@/lib/summon";

export default function HauntsPage() {
  const { snapshot, apply } = useHouse();
  const [reviewing, setReviewing] = React.useState<Haunt | null>(null);
  const [detail, setDetail] = React.useState<Haunt | null>(null);
  const pending = snapshot.haunts.filter((h) => h.status === "pending");
  const resolved = snapshot.haunts.filter((h) => h.status !== "pending");

  return (
    <>
      <PageHeader
        kicker="Detected subscriptions awaiting review"
        title="Haunts"
        description="Something looks like it is feeding on you. Nothing enters the House until you welcome it."
      />

      {pending.length === 0 ? (
        <EmptyState
          creature="specter"
          title="No haunts waiting"
          body="Checkouts seen by the browser extension, renewals found in your mailbox, and charges found in a statement appear here for your judgment."
        />
      ) : (
        <ul className="grid gap-3" data-testid="haunts">
          {pending.map((h) => {
            const Src = SOURCE[h.source];
            return (
              <li key={h.id}>
                <Card id={h.id} data-testid={`haunt-${h.id}`}>
                  <CardContent className="flex flex-wrap items-center gap-4">
                    <Creature kind="specter" state="dormant" className="size-12" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-medium">{h.title}</p>
                        <Badge variant="outline" className="gap-1 text-[0.62rem] uppercase tracking-wider">
                          <Src.icon className="size-3" /> {SOURCE[h.source].label}
                        </Badge>
                      </div>
                      <p className="text-sm text-muted-foreground">
                        {h.amountMinor ? `${formatMoney(h.amountMinor, h.currency ?? snapshot.house.currency)}${h.cycle ? ` / ${h.cycle}` : ""} · ` : ""}
                        detected {formatDate(h.detectedAt)}
                      </p>
                      {h.sourceRef && <p className="truncate text-xs text-muted-foreground">{h.sourceRef}</p>}
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" variant="outline" onClick={() => setDetail(h)} data-testid={`haunt-details-${h.id}`}>
                        Details
                      </Button>
                      <Button size="sm" onClick={() => setReviewing(h)}>
                        <Eye /> Welcome it
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => void apply({ type: "haunt.resolve", id: h.id, decision: "dismissed" })}>
                        Banish
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </li>
            );
          })}
        </ul>
      )}

      {resolved.length > 0 && (
        <p className="mt-6 text-xs text-muted-foreground">
          {resolved.filter((h) => h.status === "approved").length} welcomed, {resolved.filter((h) => h.status === "dismissed").length} banished.
        </p>
      )}

      {detail && (
        <HauntDrawer
          key={detail.id}
          haunt={detail}
          currency={snapshot.house.currency}
          onClose={() => setDetail(null)}
          onWelcome={() => {
            setReviewing(detail);
            setDetail(null);
          }}
          onBanish={() => {
            void apply({ type: "haunt.resolve", id: detail.id, decision: "dismissed" });
            setDetail(null);
          }}
        />
      )}

      <Dialog open={!!reviewing} onOpenChange={(o) => !o && setReviewing(null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl">
          {reviewing && <HauntReview key={reviewing.id} haunt={reviewing} onDone={() => setReviewing(null)} />}
        </DialogContent>
      </Dialog>
    </>
  );
}

function HauntReview({ haunt, onDone }: { haunt: Haunt; onDone: () => void }) {
  const { snapshot, apply, now } = useHouse();
  const currency = snapshot.house.currency;
  const [values, setValues] = React.useState<SummonValues>(() => ({
    ...emptyValues(now),
    name: haunt.vendor ?? haunt.title,
    brand: haunt.vendor ?? "",
    amount: haunt.amountMinor ? (haunt.amountMinor / 100).toFixed(2) : "",
    cycle: haunt.cycle ?? "monthly",
  }));
  const [errors, setErrors] = React.useState<Partial<Record<keyof SummonValues, string>>>({});
  const [saving, setSaving] = React.useState(false);
  const set = <K extends keyof SummonValues>(key: K, value: SummonValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const built = buildPossession("feeder", "other", values, currency);
    if (!built.ok) return setErrors(built.errors);
    setSaving(true);
    try {
      const r = await apply({ type: "possession.create", input: built.value, fromHauntId: haunt.id });
      if (r.ok) {
        toast.success(`${values.name} welcomed into the House`);
        onDone();
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate className="space-y-3">
      <DialogHeader>
        <DialogTitle className="font-display tracking-wide">Welcome {haunt.vendor ?? "this haunt"}?</DialogTitle>
        <DialogDescription>Check the details, then it becomes a feeder you can investigate.</DialogDescription>
      </DialogHeader>
      <SummonFields kind="feeder" values={values} errors={errors} set={set} currency={currency} autoFocus={false} />
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onDone}>
          Not yet
        </Button>
        <Button type="submit" disabled={saving}>
          Welcome it
        </Button>
      </div>
    </form>
  );
}
