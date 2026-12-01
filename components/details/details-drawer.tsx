"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, ExternalLink, FileText, Flame, HandCoins, MessageCircle, MoreHorizontal, Pencil, Skull, Swords, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useBanish } from "@/components/house/use-banish";
import { useFx } from "@/lib/haunt/fx-store";
import * as React from "react";
import { Creature } from "@/components/art/creature";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Feeder, HouseSnapshot, Possession } from "@/lib/domain/types";
import {
  computeRituals,
  estimatedValueMinor,
  expiryStatus,
  feederMonthly,
  feederVerdict,
  formatDate,
  formatMoney,
  isVisible,
  lifetimeSpend,
  monthsActive,
  nextRenewal,
  usageContext,
  usageState,
  wardStatus,
  claimable,
} from "@/lib/engine";
import { creatureFor, KIND_LABEL, SUBTYPE_LABEL, summarize, TONE_CLASS } from "@/lib/presentation";
import { useHouse } from "@/lib/repo/house-provider";
import { DIFFICULTY_WORD, grimoireFor } from "@/lib/grimoire";
import { useUi } from "@/lib/ui-store";
import { cn } from "@/lib/utils";
import { DrawerOmen, omenFor } from "./drawer-omen";

const CYCLE: Record<Feeder["cycle"], string> = { weekly: "week", monthly: "month", quarterly: "quarter", yearly: "year" };
const USAGE: Record<ReturnType<typeof usageState>, string> = {
  in_use: "In use",
  dormant: "Dormant",
  unknown: "The House can't tell",
};

function Facts({ rows }: { rows: [string, React.ReactNode][] }) {
  const shown = rows.filter(([, v]) => v !== undefined && v !== null && v !== "");
  if (shown.length === 0) return null;
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-3">
      {shown.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-[0.65rem] uppercase tracking-[0.16em] text-muted-foreground">{k}</dt>
          <dd className="truncate tabular-nums">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function Block({ title, icon: Icon, count, children }: { title: string; icon: React.ElementType; count?: number; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h3 className="flex items-center gap-2 font-display text-sm tracking-[0.14em] text-muted-foreground uppercase">
        <Icon className="size-3.5" /> {title}
        {count !== undefined && <span className="text-xs tabular-nums">{count}</span>}
      </h3>
      {children}
    </section>
  );
}

function FeederBody({ f, snapshot, now }: { f: Feeder; snapshot: HouseSnapshot; now: Date }) {
  const v = feederVerdict(f, snapshot, now);
  const renewal = nextRenewal(f, now);
  const tone = v.kind === "safe_to_exorcise" ? "border-blood/60 bg-blood/10" : v.kind === "keep" ? "border-ecto/40 bg-ecto/5" : "border-ember/50 bg-ember/10";
  return (
    <>
      <div className={cn("rounded-md border p-3", tone)} data-testid="drawer-verdict">
        <p className="font-display text-sm tracking-[0.18em]">{v.headline}</p>
        <p className="mt-1 text-sm text-muted-foreground">{v.reason}</p>
        <p className="mt-2 text-sm">{v.action}</p>
      </div>
      <Facts
        rows={[
          ["Costs", `${formatMoney(f.amountMinor, f.currency)} / ${CYCLE[f.cycle]}`],
          ["Drain", `${formatMoney(feederMonthly(f), f.currency)} / month`],
          ["Lifetime consumed", formatMoney(lifetimeSpend(f, now), f.currency)],
          ["Fed for", `${monthsActive(f, now)} months`],
          ["Started", formatDate(f.startedAt)],
          ["Next renewal", f.status === "active" && renewal ? formatDate(renewal) : undefined],
          ["Usage", f.status === "active" ? USAGE[usageState(f, now, usageContext(snapshot))] : undefined],
          ["Last used", f.lastUsedAt ? formatDate(f.lastUsedAt) : undefined],
          ["Trial ends", f.trialEndsAt ? formatDate(f.trialEndsAt) : undefined],
          ["Locked in until", f.commitmentEndsAt ? formatDate(f.commitmentEndsAt) : undefined],
          ["Recovered", f.recoveredMinor ? formatMoney(f.recoveredMinor, f.currency) : undefined],
        ]}
      />
      {(() => {
        if (f.status !== "active") return null;
        // The feeder's own way out first; otherwise what the Grimoire knows about this vendor.
        const page = grimoireFor(f.name, f.brand);
        const steps = f.cancelSteps?.length ? f.cancelSteps : page?.steps;
        const url = f.cancelUrl ?? page?.cancelUrl;
        if (!steps?.length && !url) return null;
        return (
          <Block title="The way out" icon={Swords}>
            {page && (
              <p className="mb-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                The Grimoire rates leaving {page.difficulty} of 5 ({DIFFICULTY_WORD[page.difficulty]}).
                <Link href={`/grimoire#${page.id}`} onClick={() => useUi.getState().closeDetails()} className="underline underline-offset-2">
                  Open its page
                </Link>
              </p>
            )}
            {steps?.length ? (
              <ol className="list-decimal space-y-1 pl-5 text-sm">
                {steps.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ol>
            ) : null}
            {url && (
              <a href={url} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-sm text-blood underline-offset-4 hover:underline">
                Cancellation page <ExternalLink className="size-3" />
              </a>
            )}
            <ExtensionNote feeder={f} />
          </Block>
        );
      })()}
    </>
  );
}

/** The Exorcist needs the browser extension to enter a real vendor's site. Say so where it matters. */
function ExtensionNote({ feeder }: { feeder: Feeder }) {
  const live = useUi((s) => s.extensionLive);
  const page = grimoireFor(feeder.name, feeder.brand);
  if (live || page?.sample) return null;
  return (
    <p className="mt-3 rounded-md border border-ember/35 bg-ember/10 px-3 py-2 text-xs" data-testid="drawer-extension-note">
      Want the Exorcist to try cancelling this for you? Install the{" "}
      <Link href="/extension" onClick={() => useUi.getState().closeDetails()} className="underline underline-offset-2" data-testid="drawer-extension-link">
        Possession browser extension
      </Link>
      . It walks the cancel flow, names each trick, and waits for your click before the last step.
    </p>
  );
}

function ProtectionBody({ p, now }: { p: Exclude<Possession, Feeder>; now: Date }) {
  if (p.kind === "ward") {
    const st = wardStatus(p, now);
    const value = estimatedValueMinor(p, now);
    return (
      <>
        <p className="text-sm text-muted-foreground">{st.message}</p>
        <Facts
          rows={[
            ["Provider", p.provider],
            ["Covered from", formatDate(p.startsAt)],
            ["Expires", formatDate(p.expiresAt)],
            ["Days left", st.daysLeft >= 0 ? String(st.daysLeft) : undefined],
            ["Paid", p.purchasePriceMinor !== undefined && p.currency ? formatMoney(p.purchasePriceMinor, p.currency) : undefined],
            ["Est. value now", value !== null && p.currency ? formatMoney(value, p.currency) : undefined],
          ]}
        />
      </>
    );
  }
  const st = expiryStatus(p, now);
  return (
    <Facts
      rows={[
        ["Holder", p.kind === "license" ? p.holder : undefined],
        ["Number", p.kind === "license" ? p.number : undefined],
        ["Expires", p.expiresAt ? formatDate(p.expiresAt) : "No expiry"],
        ["Status", st.state === "none" ? undefined : st.state],
      ]}
    />
  );
}

function PriceHistory({ f }: { f: Feeder }) {
  const history = f.priceHistory ?? [];
  if (history.length < 2) return null;
  return (
    <Block title="Price history" icon={Bell}>
      <ol className="space-y-1 text-sm">
        {history.map((h, i) => (
          <li key={h.at + i} className="flex justify-between gap-2 tabular-nums">
            <span className="text-muted-foreground">{formatDate(h.at)}</span>
            <span>{formatMoney(h.amountMinor, f.currency)}</span>
          </li>
        ))}
      </ol>
    </Block>
  );
}

/** One place to read everything the House knows about a possession. */
export function DetailsDrawer() {
  const { snapshot, now } = useHouse();
  const detailId = useUi((s) => s.detailId);
  const close = useUi((s) => s.closeDetails);
  const openSummon = useUi((s) => s.openSummon);
  const openConfessor = useUi((s) => s.openConfessor);

  const p = detailId ? snapshot.possessions.find((x) => x.id === detailId) : undefined;
  // Keep the last item while the sheet animates closed.
  const [shown, setShown] = React.useState<Possession | undefined>(p);
  if (p && p !== shown) setShown(p);
  const item = p ?? shown;
  const banish = useBanish();
  const [confirmDelete, setConfirmDelete] = React.useState<Possession | null>(null);

  return (
    <Sheet open={!!p} onOpenChange={(o) => !o && close()}>
      <SheetContent side="right" className="details-drawer gap-0 overflow-hidden border p-0 data-[side=right]:top-3 data-[side=right]:right-3 data-[side=right]:bottom-3 data-[side=right]:h-auto data-[side=right]:w-[calc(100%-1.5rem)] data-[side=right]:rounded-2xl data-[side=right]:sm:top-5 data-[side=right]:sm:right-5 data-[side=right]:sm:bottom-5 data-[side=right]:sm:max-w-2xl" data-testid="details-drawer">
        {item && <DrawerBody p={item} snapshot={snapshot} now={now} onClose={close} onEdit={() => {
          close();
          openSummon({ editId: item.id });
        }} onAsk={() => {
          close();
          openConfessor(`Tell me about ${item.name}. What should I do with it?`);
        }} onDelete={() => setConfirmDelete(item)} />}
      </SheetContent>
      <ConfirmDialog
        open={!!confirmDelete}
        onOpenChange={(o) => !o && setConfirmDelete(null)}
        title={confirmDelete?.kind === "feeder" ? `Banish ${confirmDelete?.name ?? ""} from the House?` : `Delete ${confirmDelete?.name ?? ""}?`}
        description="This removes it and its linked rituals and rites. You can undo it for a few seconds. To defeat a feeder and keep the record, exorcise it from the Dungeon instead."
        confirmLabel={confirmDelete?.kind === "feeder" ? "Banish" : "Delete"}
        destructive
        onConfirm={async () => {
          const target = confirmDelete;
          if (!target) return;
          setConfirmDelete(null);
          close();
          // Let the drawer slide away so the banishing happens where the item lives.
          await new Promise((r) => window.setTimeout(r, 260));
          await banish(target);
        }}
      />
    </Sheet>
  );
}

function DrawerBody({
  p,
  snapshot,
  now,
  onClose,
  onEdit,
  onAsk,
  onDelete,
}: {
  p: Possession;
  snapshot: HouseSnapshot;
  now: Date;
  onClose: () => void;
  onEdit: () => void;
  onAsk: () => void;
  onDelete: () => void;
}) {
  const router = useRouter();
  const c = creatureFor(p, now, snapshot);
  const s = summarize(p, now, usageContext(snapshot));
  const evidence = snapshot.evidence.filter((e) => e.possessionId === p.id || p.evidenceIds.includes(e.id));
  const rituals = computeRituals(snapshot, now).filter((r) => r.possessionId === p.id && r.status !== "done" && isVisible(r, now));
  const curses = snapshot.curses.filter((x) => x.possessionId === p.id && x.status === "active");
  const rites = snapshot.rites.filter((r) => r.possessionId === p.id && r.status !== "done" && r.status !== "rejected");
  const activity = snapshot.activity
    .filter((a) => a.possessionId === p.id)
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 40);
  const omen = omenFor(p, now, snapshot);

  return (
    <div className="flex h-full flex-col">
      <header className="relative flex items-start gap-3 border-b border-border p-4 pr-20 sm:p-5 sm:pr-24">
        <div className="absolute right-12 top-3">
          <DropdownMenu>
            <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Actions for ${p.name}`} data-testid="drawer-actions" />}>
              <MoreHorizontal />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuItem onClick={onEdit}>
                <Pencil /> Edit
              </DropdownMenuItem>
              <DropdownMenuItem onClick={onAsk}>
                <MessageCircle /> Ask the Confessor
              </DropdownMenuItem>
              {p.kind === "feeder" && p.status === "active" && (
                <DropdownMenuItem
                  onClick={() => {
                    onClose();
                    if (!useFx.getState().descend(`/dungeon?room=feeding#${p.id}`)) router.push(`/dungeon?room=feeding#${p.id}`);
                  }}
                >
                  <Swords /> Investigate
                </DropdownMenuItem>
              )}
              {p.kind === "feeder" && p.status === "active" && (
                <DropdownMenuItem onClick={() => useUi.getState().askExorcist(p.id)}>
                  <Flame /> Send the Exorcist
                </DropdownMenuItem>
              )}
              {claimable(snapshot, p) && (
                <DropdownMenuItem onClick={() => useUi.getState().openClaim(p.id)}>
                  <HandCoins /> Prepare a claim
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onClick={onDelete}>
                <Trash2 /> {p.kind === "feeder" ? "Banish" : "Delete"}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
        <Creature kind={c.kind} state={c.state} className="size-14 shrink-0" />
        <div className="min-w-0">
          <SheetTitle className="font-display text-lg tracking-wide sm:text-xl">{p.name}</SheetTitle>
          <SheetDescription>
            {KIND_LABEL[p.kind]} · {SUBTYPE_LABEL[p.subtype] ?? p.subtype}
            {p.brand ? ` · ${p.brand}` : ""}
          </SheetDescription>
          <Badge variant="outline" className={cn("mt-2 text-[0.62rem] tracking-wider", TONE_CLASS[s.tone])}>
            {s.status}
          </Badge>
        </div>
      </header>

      <Tabs defaultValue="overview" className="flex min-h-0 flex-1 flex-col gap-0">
        <TabsList variant="line" className="no-scrollbar w-full justify-start gap-1 overflow-x-auto border-b border-border px-3 sm:px-5" aria-label="Details">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="evidence">
            Evidence <span className="tabular-nums text-muted-foreground">{evidence.length}</span>
          </TabsTrigger>
          <TabsTrigger value="rituals">
            Rituals &amp; rites <span className="tabular-nums text-muted-foreground">{rituals.length + rites.length}</span>
          </TabsTrigger>
          <TabsTrigger value="activity">History</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="min-h-0 flex-1 space-y-6 overflow-y-auto p-5">
          {curses.length > 0 && (
            <Block title="Hexes" icon={Skull} count={curses.length}>
              <ul className="space-y-2">
                {curses.map((x) => (
                  <li key={x.id} className="rounded-md border border-blood/50 bg-blood/10 p-3 text-sm">
                    <p className="font-medium">{x.title}</p>
                    <p className="mt-1 text-muted-foreground">{x.hazard}</p>
                    {x.remedy && <p className="mt-1">{x.remedy}</p>}
                  </li>
                ))}
              </ul>
            </Block>
          )}
          {p.kind === "feeder" ? <FeederBody f={p} snapshot={snapshot} now={now} /> : <ProtectionBody p={p} now={now} />}
          {(p.model || p.serial) && (
            <Facts
              rows={[
                ["Model", p.model],
                ["Serial", p.serial],
              ]}
            />
          )}
          {p.notes && <p className="whitespace-pre-wrap rounded-md border border-border bg-muted/30 p-3 text-sm">{p.notes}</p>}
        </TabsContent>

        <TabsContent value="evidence" className="min-h-0 flex-1 space-y-3 overflow-y-auto p-5">
          {evidence.length === 0 ? (
            <p className="text-sm text-muted-foreground">No receipts yet. Drop one anywhere to feed the Cauldron, and the House will file it here.</p>
          ) : (
            <ul className="divide-y divide-border rounded-md border border-border">
              {evidence.map((e) => (
                <li key={e.id} className="flex items-center gap-3 px-3 py-2.5 text-sm">
                  <FileText className="size-4 shrink-0 text-muted-foreground" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate">{e.title}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {e.fileName} · {formatDate(e.uploadedAt)}
                    </p>
                  </div>
                  {e.url && (
                    <a href={e.url} target="_blank" rel="noreferrer noopener" className="shrink-0 text-xs text-blood underline-offset-4 hover:underline">
                      Open
                    </a>
                  )}
                </li>
              ))}
            </ul>
          )}
        </TabsContent>

        <TabsContent value="rituals" className="min-h-0 flex-1 space-y-6 overflow-y-auto p-5">
          {rituals.length === 0 && rites.length === 0 && <p className="text-sm text-muted-foreground">Nothing is due and no rite is open for this.</p>}
          {rituals.length > 0 && (
            <Block title="Rituals" icon={Bell} count={rituals.length}>
              <ul className="space-y-1 text-sm">
                {rituals.map((r) => (
                  <li key={r.id} className="flex justify-between gap-2">
                    <span className="truncate">{r.label}</span>
                    <span className="shrink-0 text-muted-foreground">{formatDate(r.dueAt)}</span>
                  </li>
                ))}
              </ul>
            </Block>
          )}
          {rites.length > 0 && (
            <Block title="Rites" icon={Swords} count={rites.length}>
              <ul className="space-y-1 text-sm">
                {rites.map((r) => (
                  <li key={r.id} className="flex justify-between gap-2">
                    <span className="truncate">{r.title}</span>
                    <span className="shrink-0 text-xs uppercase tracking-wider text-muted-foreground">{r.status}</span>
                  </li>
                ))}
              </ul>
              <Link href="/dungeon/rites" onClick={onClose} className="text-sm text-blood underline-offset-4 hover:underline">
                Open the Rites board
              </Link>
            </Block>
          )}
        </TabsContent>

        <TabsContent value="activity" className="min-h-0 flex-1 space-y-6 overflow-y-auto p-5">
          {p.kind === "feeder" && <PriceHistory f={p} />}
          {activity.length === 0 ? (
            <p className="text-sm text-muted-foreground">No movement recorded yet.</p>
          ) : (
            <Block title="Movement" icon={Bell}>
              <ol className="space-y-2 border-l border-border pl-3 text-sm">
                {activity.map((a) => (
                  <li key={a.id}>
                    <p>{a.text}</p>
                    <p className="text-xs text-muted-foreground">{formatDate(a.at)}</p>
                  </li>
                ))}
              </ol>
            </Block>
          )}
        </TabsContent>
      </Tabs>

      <DrawerOmen omen={omen} />
    </div>
  );
}
