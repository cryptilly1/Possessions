"use client";
import * as React from "react";
import { toast } from "sonner";
import { AlertTriangle, Copy, Download, ExternalLink, FileText, HandCoins } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import type { HouseOp, OpResult } from "@/lib/domain/ops";
import type { Claim, HouseSnapshot, Rite } from "@/lib/domain/types";
import { claimPacket, formatDate, formatMoney, latestClaimRite, openClaimRite, type ClaimPacket } from "@/lib/engine";
import { useHouse } from "@/lib/repo/house-provider";
import { useUi } from "@/lib/ui-store";
import { cn } from "@/lib/utils";

type Outcome = NonNullable<Claim["outcome"]>;
const OUTCOMES: { id: Outcome; label: string }[] = [
  { id: "replacement", label: "Replacement" },
  { id: "repair", label: "Repair" },
  { id: "refund", label: "Refund" },
  { id: "credit", label: "Credit" },
];
const OUTCOME_WORD: Record<Outcome, string> = { replacement: "a replacement worth", repair: "a repair worth", refund: "a refund of", credit: "a credit of" };

const toMinor = (v: string) => {
  const n = Number(v.replace(/[^\d.]/g, ""));
  return v.trim() && Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
};

/** Mounted once in the shell. Opens for any ward, or anything under an active recall. */
export function ClaimHost() {
  const id = useUi((s) => s.claimFor);
  const close = useUi((s) => s.closeClaim);
  const { snapshot, now } = useHouse();
  const packet = id ? claimPacket(snapshot, id, now) : null;
  return (
    <Dialog open={!!packet} onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-2xl" data-testid="claim-packet">
        {packet && id && <ClaimBody possessionId={id} packet={packet} />}
      </DialogContent>
    </Dialog>
  );
}

function ClaimBody({ possessionId, packet }: { possessionId: string; packet: ClaimPacket }) {
  const { snapshot, apply, now } = useHouse();
  const close = useUi((s) => s.closeClaim);
  // A finished claim stays on screen until you start a new one for a new problem.
  const [fresh, setFresh] = React.useState(false);
  const rite = fresh ? openClaimRite(snapshot, possessionId) : latestClaimRite(snapshot, possessionId);
  const claim = rite?.claim;
  const closed = claim?.status === "paid" || claim?.status === "denied";
  const cursed = snapshot.curses.some((c) => c.possessionId === possessionId && c.status === "active");
  const p = snapshot.possessions.find((x) => x.id === possessionId);
  const [reference, setReference] = React.useState(claim?.reference ?? "");
  const [outcome, setOutcome] = React.useState<Outcome>(packet.kind === "recall" ? "replacement" : "repair");
  const [amount, setAmount] = React.useState("");
  const [lift, setLift] = React.useState(true);
  const [busy, setBusy] = React.useState(false);

  /** Run ops in order, each on the snapshot the last one produced. Stops at the first refusal. */
  const run = async (ops: ((s: HouseSnapshot) => HouseOp | null)[]): Promise<HouseSnapshot | null> => {
    let s = snapshot;
    for (const make of ops) {
      const op = make(s);
      if (!op) continue;
      const r: OpResult = await apply(op);
      if (!r.ok) return null;
      s = r.snapshot;
    }
    return s;
  };
  const riteOf = (s: HouseSnapshot): Rite | undefined => openClaimRite(s, possessionId);

  /** The claim lives on a human-gated rite. Opening one here is your approval to work on it. */
  const ensure = (s: HouseSnapshot): HouseOp | null =>
    riteOf(s)
      ? null
      : {
          type: "rite.propose",
          proposals: [
            {
              // A second claim on the same thing gets its own rite, so the first one's record stays as it was.
              id: s.rites.some((r) => r.id === `rite:claim:${possessionId}`) ? `rite:claim:${possessionId}:${s.rites.length + 1}` : `rite:claim:${possessionId}`,
              houseId: s.house.id,
              type: "claim_prep",
              possessionId,
              title: packet.title,
              verdict: packet.kind === "recall" ? "VERDICT: CLAIM THE RECALL REMEDY" : "VERDICT: CLAIM THE WARRANTY",
              detail: "You opened this claim from its packet.",
              risk: "high",
            },
          ],
        };
  const approve = (s: HouseSnapshot): HouseOp | null => {
    const r = riteOf(s);
    return r?.status === "todo" ? { type: "rite.transition", id: r.id, to: "doing", actor: "human" } : null;
  };
  const answer = (s: HouseSnapshot): HouseOp | null => {
    const r = riteOf(s);
    return r?.inbox && !r.inbox.answer ? { type: "rite.answer", id: r.id, answer: "Recorded the outcome from the claim packet" } : null;
  };
  const prepared = (s: HouseSnapshot): HouseOp | null => {
    const r = riteOf(s);
    return r?.status === "doing" ? { type: "rite.transition", id: r.id, to: "review", actor: "agent" } : null;
  };

  const markFiled = async () => {
    setBusy(true);
    try {
      const ok = await run([ensure, approve, (s) => ({ type: "claim.update", riteId: riteOf(s)!.id, kind: packet.kind, status: "filed", reference })]);
      if (ok) toast.success("Claim filed", { description: reference ? `Case ${reference}. Record what comes back when it does.` : "Record what comes back when it does." });
    } finally {
      setBusy(false);
    }
  };

  const record = async () => {
    const minor = toMinor(amount);
    if (minor === null) {
      toast.error("Enter what it was worth", { description: "A free replacement is worth what it would have cost to buy." });
      return;
    }
    setBusy(true);
    try {
      await run([
        ensure,
        approve,
        (s) => ({ type: "claim.update", riteId: riteOf(s)!.id, kind: packet.kind, status: "paid", reference, outcome, amountMinor: minor, liftCurse: cursed && lift }),
        answer,
        prepared,
        // Only your click closes a high-risk rite.
        (s) => {
          const r = riteOf(s);
          return r?.status === "review" ? { type: "rite.transition", id: r.id, to: "done", actor: "human" } : null;
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  const denied = async () => {
    setBusy(true);
    try {
      await run([
        ensure,
        approve,
        (s) => ({ type: "claim.update", riteId: riteOf(s)!.id, kind: packet.kind, status: "denied", reference }),
        (s) => {
          const r = riteOf(s);
          return r && r.status !== "done" && r.status !== "rejected" ? { type: "rite.transition", id: r.id, to: "rejected", actor: "human" } : null;
        },
      ]);
      toast("Claim denied", { description: "It is recorded. If you disagree, the packet is still yours to send again." });
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(packet.text);
      toast.success("Packet copied", { description: "Paste it into the provider's form or an email." });
    } catch {
      toast.error("Copy was blocked", { description: "Use Download instead." });
    }
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([packet.text], { type: "text/plain" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `claim-${packet.name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <DialogHeader>
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className={cn("text-[0.62rem] uppercase tracking-wider", packet.kind === "recall" ? "border-blood/50 text-blood" : "border-spectre/50 text-spectre")}>
            {packet.kind === "recall" ? "Recall remedy" : "Warranty claim"}
          </Badge>
          {claim && <Badge variant="outline" className="text-[0.62rem] uppercase tracking-wider" data-testid="claim-status">{claim.status}</Badge>}
        </div>
        <DialogTitle className="font-display tracking-wide">The claim packet: {packet.name}</DialogTitle>
        <DialogDescription>Everything they will ask for, gathered from your House. What is missing is named, so nothing comes back to you twice.</DialogDescription>
      </DialogHeader>

      <dl className="grid gap-x-4 gap-y-2 rounded-lg border border-border p-3 text-sm sm:grid-cols-[10rem_1fr]" data-testid="claim-lines">
        {packet.lines.map((l) => (
          <React.Fragment key={l.label}>
            <dt className="text-xs uppercase tracking-wider text-muted-foreground">{l.label}</dt>
            <dd className={cn(!l.value && "text-ember")}>{l.value ?? "Missing"}</dd>
          </React.Fragment>
        ))}
      </dl>

      {packet.gaps.length > 0 && !closed && (
        <div className="space-y-2 rounded-lg border border-ember/40 bg-ember/10 p-3 text-sm" data-testid="claim-gaps">
          <p className="flex items-center gap-1.5 font-medium">
            <AlertTriangle className="size-4 text-ember" /> Before you send it
          </p>
          <ul className="space-y-1.5">
            {packet.gaps.map((g) => (
              <li key={g.key} className="flex flex-wrap items-center justify-between gap-2">
                <span>{g.label}</span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    close();
                    if (g.fix === "evidence") useUi.getState().requestEvidencePick();
                    else useUi.getState().openSummon({ editId: possessionId });
                  }}
                >
                  {g.fix === "evidence" ? "Attach it" : "Add it"}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="space-y-1 text-sm">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">Evidence attached</p>
        {packet.evidence.length ? (
          <ul className="space-y-1">
            {packet.evidence.map((e) => (
              <li key={e.id} className="flex items-center gap-2">
                <FileText className="size-4 text-muted-foreground" /> {e.title} <span className="text-xs text-muted-foreground">{e.fileName}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">None yet.</p>
        )}
      </div>

      <div className="space-y-1 text-sm">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-muted-foreground">What to do</p>
        <ol className="list-decimal space-y-1 pl-5">
          {packet.steps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
        {packet.official && (
          <a href={packet.official.url} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-blood underline-offset-4 hover:underline">
            {packet.official.label} <ExternalLink className="size-3" />
          </a>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => void copy()}>
          <Copy /> Copy the packet
        </Button>
        <Button variant="outline" size="sm" onClick={download} data-testid="claim-download">
          <Download /> Download
        </Button>
      </div>

      <section className="space-y-3 rounded-lg border border-border bg-muted/30 p-3" aria-label="Claim status">
        {claim?.status === "paid" ? (
          <p className="flex items-center gap-2 text-sm text-ecto" data-testid="claim-paid">
            <HandCoins className="size-4" /> Paid out {claim.paidAt ? formatDate(claim.paidAt) : ""}: {OUTCOME_WORD[claim.outcome ?? "refund"]} {formatMoney(claim.amountMinor ?? 0, claim.currency ?? snapshot.house.currency)}.
          </p>
        ) : claim?.status === "denied" ? (
          <p className="text-sm text-muted-foreground">Denied. The packet is still yours to send again.</p>
        ) : null}
        {closed && (
          <Button size="sm" variant="outline" onClick={() => setFresh(true)}>
            Start a new claim
          </Button>
        )}
        {!closed && (
          <>
            <p className="text-sm">
              {claim?.status === "filed" ? `Filed ${claim.filedAt ? formatDate(claim.filedAt) : ""}${claim.reference ? `, case ${claim.reference}` : ""}. Waiting for them.` : "Not filed yet. Send the packet, then mark it filed."}
            </p>
            <div className="flex flex-wrap items-end gap-2">
              <label className="grid gap-1 text-xs text-muted-foreground">
                Case or claim number (optional)
                <Input value={reference} onChange={(e) => setReference(e.target.value)} maxLength={60} className="h-8 w-56" aria-label="Case number" />
              </label>
              {claim?.status !== "filed" && (
                <Button size="sm" variant="outline" disabled={busy} onClick={() => void markFiled()} data-testid="claim-file">
                  Mark as filed
                </Button>
              )}
            </div>
            <div className="space-y-2 border-t border-border pt-3">
              <p className="text-sm font-medium">When something comes back</p>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="What came back">
                {OUTCOMES.map((o) => (
                  <Button key={o.id} size="sm" variant={outcome === o.id ? "default" : "outline"} aria-pressed={outcome === o.id} onClick={() => setOutcome(o.id)}>
                    {o.label}
                  </Button>
                ))}
              </div>
              <div className="flex flex-wrap items-end gap-2">
                <label className="grid gap-1 text-xs text-muted-foreground">
                  Worth ({snapshot.house.currency})
                  <Input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder={p?.kind === "ward" && p.purchasePriceMinor ? String(p.purchasePriceMinor / 100) : "49.00"} className="h-8 w-32" aria-label="What it was worth" />
                </label>
                <Button size="sm" disabled={busy} onClick={() => void record()} data-testid="claim-record">
                  <HandCoins /> Record what came back
                </Button>
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => void denied()}>
                  They said no
                </Button>
              </div>
              {cursed && (
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={lift} onChange={(e) => setLift(e.target.checked)} className="size-4 accent-[var(--color-ecto)]" />
                  The remedy arrived. Lift the curse.
                </label>
              )}
              <p className="text-xs text-muted-foreground">Recording it closes the rite. That is a human step, and this click is yours. Prepared {formatDate(now)}.</p>
            </div>
          </>
        )}
      </section>
    </>
  );
}
