"use client";

import Link from "next/link";
import * as React from "react";
import { ExternalLink, Flame, HandCoins, MessageCircleQuestion, Undo2 } from "lucide-react";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { Rite, RiteStatus } from "@/lib/domain/types";
import { canTransition, formatDate, formatMoney, nextRenewal } from "@/lib/engine";
import { grimoireFor } from "@/lib/grimoire";
import { useHouse } from "@/lib/repo/house-provider";
import { useUi } from "@/lib/ui-store";
import { cn } from "@/lib/utils";

const TYPE_LABEL: Record<Rite["type"], string> = {
  exorcise: "Exorcism",
  renew_prep: "Renewal prep",
  claim_prep: "Claim prep",
  report: "Report",
};

/** What the agent assembled for the human to review before the final rite. */
function usePacket(rite: Rite) {
  const { snapshot, now } = useHouse();
  const p = snapshot.possessions.find((x) => x.id === rite.possessionId);
  const evidence = snapshot.evidence.filter((e) => e.possessionId === rite.possessionId).map((e) => e.title);
  const steps: string[] = [];
  let cancelUrl: string | undefined;
  if (p?.kind === "feeder") {
    const r = nextRenewal(p, now);
    if (r) steps.push(`Cancel before ${formatDate(r)} to avoid the next charge.`);
    // The feeder's own steps first; otherwise what the Grimoire knows about this vendor.
    const page = grimoireFor(p.name, p.brand);
    steps.push(...(p.cancelSteps ?? page?.steps ?? []));
    cancelUrl = p.cancelUrl ?? page?.cancelUrl;
  } else if (p?.kind === "ward") {
    steps.push(`Provider: ${p.provider ?? "unknown"}`);
    if (p.serial) steps.push(`Serial number: ${p.serial}`);
    steps.push(`Coverage ends ${formatDate(p.expiresAt)}`);
  } else {
    const curse = snapshot.curses.find((c) => c.possessionId === rite.possessionId && c.status === "active");
    if (curse?.remedy) steps.push(curse.remedy);
  }
  return { evidence, steps, cancelUrl, name: p?.name };
}

export function RiteCard({ rite }: { rite: Rite }) {
  const { apply } = useHouse();
  const packet = usePacket(rite);
  const [confirm, setConfirm] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [reply, setReply] = React.useState("");

  const move = async (to: RiteStatus, actor: "human" | "agent" = "human") => {
    setBusy(true);
    try {
      return await apply({ type: "rite.transition", id: rite.id, to, actor });
    } finally {
      setBusy(false);
    }
  };

  /** The "agent" prepares the packet. Renewal and claim prep ask the human a question first. */
  const prepare = async () => {
    const needsQuestion = (rite.type === "renew_prep" || rite.type === "claim_prep") && !rite.inbox;
    if (needsQuestion) {
      await apply({
        type: "rite.ask",
        id: rite.id,
        question:
          rite.type === "renew_prep"
            ? "Do you want to renew this coverage, or prepare a claim for an existing problem?"
            : "How should the packet be prepared?",
        options: rite.type === "renew_prep" ? ["Renew coverage", "Prepare a claim", "Just keep the packet ready"] : ["Request the replacement", "Request a refund", "Just keep the packet ready"],
      });
      return;
    }
    await move("review", "agent");
  };

  const answer = async (text: string) => {
    if (!text.trim()) return;
    const r = await apply({ type: "rite.answer", id: rite.id, answer: text.trim() });
    if (r.ok) await move("review", "agent");
    setReply("");
  };

  const gateToDone = canTransition(rite, "done", "human");
  const waiting = rite.inbox && !rite.inbox.answer;

  return (
    <Card id={rite.id} className={cn("target:border-blood/70", rite.risk === "high" && "border-blood/30")} data-testid={rite.id}>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="outline" className="text-[0.6rem] uppercase tracking-wider">
            {TYPE_LABEL[rite.type]}
          </Badge>
          {rite.risk === "high" && (
            <Badge variant="outline" className="border-blood/50 text-[0.6rem] uppercase tracking-wider text-blood">
              Human gate
            </Badge>
          )}
        </div>
        <div>
          <h3 className="font-display text-base tracking-wide">{rite.title}</h3>
          {rite.claim && (
            <p className={cn("text-xs", rite.claim.status === "paid" ? "text-ecto" : "text-muted-foreground")} data-testid={`claim-state-${rite.id}`}>
              {rite.claim.status === "paid"
                ? `Paid out: ${formatMoney(rite.claim.amountMinor ?? 0, rite.claim.currency ?? "USD")} (${rite.claim.outcome})`
                : rite.claim.status === "filed"
                  ? `Claim filed${rite.claim.reference ? `, case ${rite.claim.reference}` : ""}`
                  : rite.claim.status === "denied"
                    ? "Claim denied"
                    : "Claim drafted"}
            </p>
          )}
          <p className="text-xs font-semibold tracking-wider text-blood">{rite.verdict}</p>
          {rite.detail && <p className="mt-1 text-sm text-muted-foreground">{rite.detail}</p>}
        </div>

        {waiting && rite.inbox && (
          <div className="space-y-2 rounded-md border border-spectre/50 bg-spectre/10 p-3" role="group" aria-label="Agent inbox">
            <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-spectre">
              <MessageCircleQuestion className="size-3.5" /> The agent paused and needs you
            </p>
            <p className="text-sm">{rite.inbox.question}</p>
            {rite.inbox.options?.length ? (
              <div className="flex flex-wrap gap-1.5">
                {rite.inbox.options.map((o) => (
                  <Button key={o} size="sm" variant="outline" onClick={() => void answer(o)}>
                    {o}
                  </Button>
                ))}
              </div>
            ) : (
              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void answer(reply);
                }}
              >
                <Input value={reply} onChange={(e) => setReply(e.target.value)} aria-label="Your reply" />
                <Button type="submit" size="sm">
                  Reply
                </Button>
              </form>
            )}
          </div>
        )}

        {rite.inbox?.answer && (
          <p className="text-xs text-muted-foreground">
            You answered: <span className="text-foreground">{rite.inbox.answer}</span>
          </p>
        )}

        {(rite.status === "review" || rite.status === "done") && (
          <div className="space-y-2 rounded-md border border-border bg-muted/40 p-3 text-sm">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Prepared packet</p>
            {packet.steps.length > 0 && (
              <ol className="list-decimal space-y-0.5 pl-5">
                {packet.steps.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ol>
            )}
            {packet.evidence.length > 0 && <p className="text-xs text-muted-foreground">Evidence attached: {packet.evidence.join(", ")}</p>}
            {packet.cancelUrl && rite.status === "review" && (
              <a href={packet.cancelUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-blood underline underline-offset-2">
                Open the cancel page <ExternalLink className="size-3" />
              </a>
            )}
          </div>
        )}

        <div className="flex flex-wrap gap-1.5">
          {rite.type === "exorcise" && rite.possessionId && (rite.status === "todo" || rite.status === "doing" || rite.status === "review") && (
            <Button size="sm" variant="destructive" disabled={busy} onClick={() => useUi.getState().askExorcist(rite.possessionId!)}>
              <Flame /> Send the Exorcist
            </Button>
          )}
          {(rite.type === "claim_prep" || rite.type === "renew_prep") && rite.possessionId && rite.status !== "rejected" && (
            <Button size="sm" variant={rite.status === "done" ? "ghost" : "outline"} onClick={() => useUi.getState().openClaim(rite.possessionId!)}>
              <HandCoins /> {rite.claim?.status === "paid" ? "See the claim" : "Open the claim packet"}
            </Button>
          )}
          {rite.status === "todo" && (
            <>
              <Button size="sm" disabled={busy} onClick={() => void move("doing")}>
                Approve
              </Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => void move("rejected")}>
                Reject
              </Button>
            </>
          )}
          {rite.status === "doing" && !waiting && (
            <>
              <Button size="sm" disabled={busy} onClick={() => void prepare()}>
                Prepare the packet
              </Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => void move("rejected")}>
                Reject
              </Button>
            </>
          )}
          {rite.status === "review" && (
            <>
              <Button size="sm" variant="destructive" disabled={busy || !gateToDone.ok} onClick={() => setConfirm(true)}>
                <Flame /> {rite.type === "exorcise" ? "Execute exorcism" : "Mark complete"}
              </Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => void move("doing")}>
                <Undo2 /> Back to doing
              </Button>
            </>
          )}
          {rite.status === "rejected" && (
            <Button size="sm" variant="outline" disabled={busy} onClick={() => void move("todo")}>
              Reconsider
            </Button>
          )}
          {rite.status === "done" && rite.type === "exorcise" && (
            <Link href={`/graveyard#${rite.possessionId}`} className="text-sm text-ecto underline underline-offset-2">
              See it in the Graveyard
            </Link>
          )}
        </div>
      </CardContent>

      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={rite.type === "exorcise" ? `Exorcise ${packet.name ?? "this feeder"}?` : "Complete this rite?"}
        description={
          rite.type === "exorcise"
            ? "This moves the feeder to the Graveyard and records the money you recover. Cancel the real subscription with the prepared steps, and do it before the next charge."
            : "Only you can finish this rite. Confirm that the prepared steps are done."
        }
        confirmLabel={rite.type === "exorcise" ? "Yes, exorcise it" : "Complete"}
        destructive={rite.type === "exorcise"}
        busy={busy}
        onConfirm={async () => {
          const r = await move("done");
          if (r?.ok) setConfirm(false);
        }}
      />
    </Card>
  );
}
