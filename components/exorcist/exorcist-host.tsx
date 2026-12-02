"use client";
import Link from "next/link";
import * as React from "react";
import { toast } from "sonner";
import { Flame, ScrollText, ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { Feeder, HouseSnapshot } from "@/lib/domain/types";
import type { RiteProposal } from "@/lib/engine/rites";
import { formatDate } from "@/lib/engine/time";
import { formatMoney } from "@/lib/engine/money";
import { storeEvidenceFile } from "@/lib/evidence/storage";
import { exorcistWindowName } from "@/lib/exorcist/agent";
import { drainPageResults, EXORCIST_CHANNEL, sendPageJob } from "@/lib/exorcist/page-channel";
import { DARK_PATTERNS, distinctPatterns } from "@/lib/exorcist/patterns";
import { EXORCIST_PROTOCOL, exorcismEvidence, isSampleStore, parseExorcistMessage, resolveCancelUrl, type ExorcismResult, type ExorcistJob } from "@/lib/exorcist/protocol";
import { grimoireFor } from "@/lib/grimoire";
import { useHouse } from "@/lib/repo/house-provider";
import { useUi } from "@/lib/ui-store";

const riteIdFor = (possessionId: string) => `rite:exorcise:${possessionId}`;
const post = (m: Record<string, unknown>) => window.postMessage({ version: EXORCIST_PROTOCOL, ...m }, window.location.origin);

/** Replies from the extension to "go", keyed by job id. */
const waiting = new Map<string, (reply: { ok: boolean; needsPermission?: boolean; reason?: string }) => void>();

function askExtension(job: ExorcistJob): Promise<{ ok: boolean; needsPermission?: boolean; reason?: string } | null> {
  return new Promise((resolve) => {
    const t = window.setTimeout(() => {
      waiting.delete(job.id);
      resolve(null);
    }, 4000);
    waiting.set(job.id, (r) => {
      window.clearTimeout(t);
      waiting.delete(job.id);
      resolve(r);
    });
    post({ type: "possession:exorcise", job });
  });
}

/** Where the Exorcist would go for this feeder, and whether it can get there from this browser. */
export function exorcistRoute(feeder: Feeder, extensionLive: boolean, origin: string) {
  const entry = grimoireFor(feeder.name, feeder.brand);
  const target = resolveCancelUrl(feeder.cancelUrl ?? entry?.cancelUrl, origin);
  const sample = !!target && isSampleStore(target, origin);
  const via: ExorcistJob["via"] | null = !target ? null : extensionLive ? "extension" : sample ? "page" : null;
  return { entry, target, sample, via, host: target ? new URL(target).host : null };
}

export function ExorcistHost() {
  const { snapshot, apply } = useHouse();
  const latest = React.useRef({ snapshot, apply });
  React.useEffect(() => {
    latest.current = { snapshot, apply };
  });

  React.useEffect(() => {
    const handled = new Set<string>();
    let queue: Promise<void> = Promise.resolve();

    const receive = async (r: ExorcismResult) => {
      if (handled.has(r.id)) return;
      handled.add(r.id);
      const { snapshot: s, apply: run } = latest.current;
      const p = s.possessions.find((x) => x.id === r.possessionId);
      if (!p) return;

      if (r.outcome !== "cancelled") {
        const text =
          r.outcome === "paused"
            ? `${r.vendor} paused the membership instead of cancelling it. The Exorcist caught it.`
            : `The Exorcist turned back from ${r.vendor}. ${r.reason ?? ""}`.trim();
        await run({ type: "activity.log", kind: "exorcist", text, possessionId: p.id });
        toast.warning(r.outcome === "paused" ? "Paused, not cancelled" : "The Exorcist turned back", { description: text });
        return;
      }

      const ev = exorcismEvidence(r, p.name);
      let snap: HouseSnapshot = s;
      if (!s.evidence.some((e) => e.id === ev.id)) {
        const url = await storeEvidenceFile(new File([ev.text], ev.fileName, { type: "text/plain" }), s.house.id);
        const added = await run({
          type: "evidence.add",
          evidence: { id: ev.id, title: ev.title, fileName: ev.fileName, mime: ev.mime, possessionId: p.id, url, note: ev.note, extracted: { vendor: r.vendor } },
        });
        if (!added.ok) return;
        snap = added.snapshot;
        const named = distinctPatterns(r.darkPatterns).map((d) => d.label);
        if (named.length) {
          const logged = await run({ type: "activity.log", kind: "exorcist", text: `The Exorcist named ${named.length} dark pattern${named.length === 1 ? "" : "s"} at ${r.vendor}: ${named.join(", ")}.`, possessionId: p.id });
          if (logged.ok) snap = logged.snapshot;
        }
      }
      // Remembered on the feeder, so its death certificate can say what it tried.
      const tricks = distinctPatterns(r.darkPatterns).map((d) => DARK_PATTERNS[d.kind].label);
      const fresh = snap.possessions.find((x) => x.id === p.id);
      if (tricks.length && fresh?.kind === "feeder") {
        const u = await run({ type: "possession.update", id: p.id, patch: { exitTricks: tricks } });
        if (u.ok) snap = u.snapshot;
      }
      // The agent prepared it. Sealing it stays with the person.
      const rite = snap.rites.find((x) => x.id === (r.riteId ?? riteIdFor(p.id)));
      if (rite?.status === "doing") await run({ type: "rite.transition", id: rite.id, to: "review", actor: "agent" });
      useUi.getState().setExorcistReturn(r);
    };

    const enqueue = (results: ExorcismResult[]) => {
      for (const r of results) queue = queue.then(() => receive(r)).catch(() => {});
    };

    const onMessage = (e: MessageEvent) => {
      if (e.source !== window || e.origin !== window.location.origin) return;
      const msg = parseExorcistMessage(e.data);
      if (!msg) return;
      if (msg.kind === "reply") {
        waiting.get(msg.jobId)?.(msg);
        return;
      }
      enqueue(msg.results);
      post({ type: "possession:exorcisms-ack", ids: msg.receivedIds });
    };

    const drain = () => enqueue(drainPageResults());
    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel(EXORCIST_CHANNEL);
      channel.onmessage = (e) => {
        if (e.data?.type === "result") drain();
        if (e.data?.type === "home") window.focus();
      };
    } catch {
      // No BroadcastChannel: focus still drains.
    }
    window.addEventListener("message", onMessage);
    window.addEventListener("focus", drain);
    drain();
    return () => {
      window.removeEventListener("message", onMessage);
      window.removeEventListener("focus", drain);
      channel?.close();
    };
  }, []);

  return (
    <>
      <DispatchDialog />
      <ReturnDialog />
    </>
  );
}

function DispatchDialog() {
  const { snapshot, apply, now } = useHouse();
  const id = useUi((s) => s.exorcistFor);
  const close = useUi((s) => s.closeExorcist);
  const live = useUi((s) => s.extensionLive);
  const [busy, setBusy] = React.useState(false);
  // The dialog only opens after a click, so this never runs during server rendering with a feeder chosen.
  const origin = typeof window === "undefined" ? "" : window.location.origin;

  const feeder = snapshot.possessions.find((p): p is Feeder => p.id === id && p.kind === "feeder");
  const route = feeder && origin ? exorcistRoute(feeder, live, origin) : null;
  const rite = feeder ? snapshot.rites.find((r) => r.id === riteIdFor(feeder.id)) : undefined;

  /** Put the rite on the board if it is not there, and approve it: sending the Exorcist is the human's "go". */
  const approvedRite = async (f: Feeder): Promise<string | null> => {
    const rid = riteIdFor(f.id);
    let current = snapshot.rites.find((r) => r.id === rid);
    if (!current) {
      const proposal: RiteProposal = {
        id: rid,
        houseId: snapshot.house.id,
        type: "exorcise",
        possessionId: f.id,
        title: `Exorcise ${f.name}`,
        verdict: "VERDICT: YOU CHOSE TO EXORCISE",
        detail: `You sent the Exorcist on ${formatDate(now)}. Ending it saves ${formatMoney(f.amountMinor, f.currency)} each ${f.cycle.replace(/ly$/, "")}.`,
        risk: "high",
      };
      const r = await apply({ type: "rite.propose", proposals: [proposal] });
      if (!r.ok) return null;
      current = r.snapshot.rites.find((x) => x.id === rid);
    }
    if (!current || current.status === "done") return null;
    if (current.status === "rejected") {
      const r = await apply({ type: "rite.transition", id: rid, to: "todo", actor: "human" });
      if (!r.ok) return null;
      current = { ...current, status: "todo" };
    }
    if (current.status === "todo") {
      const r = await apply({ type: "rite.transition", id: rid, to: "doing", actor: "human" });
      if (!r.ok) return null;
    }
    return rid;
  };

  const send = async () => {
    if (!feeder || !route?.target || !route.via) return;
    const job: ExorcistJob = {
      id: `exo_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`,
      possessionId: feeder.id,
      vendor: feeder.name,
      cancelUrl: route.target,
      via: route.via,
      createdAt: new Date().toISOString(),
      // Slow enough to read each step on a recording, quicker under test automation.
      pace: navigator.webdriver ? 400 : 1500,
    };
    // Opened now, inside the click, so the browser does not block it. It is pointed at the store once the job is saved.
    const tab = job.via === "page" ? window.open("about:blank", exorcistWindowName(job.id)) : null;
    if (job.via === "page" && !tab) {
      toast.error("The browser blocked the new tab", { description: "Allow pop-ups for this site, then send the Exorcist again." });
      return;
    }
    setBusy(true);
    try {
      const riteId = await approvedRite(feeder);
      if (!riteId) {
        tab?.close();
        return;
      }
      job.riteId = riteId;
      if (job.via === "page" && tab) {
        try {
          localStorage.removeItem("northwind:status"); // a fresh membership for the sample store to cancel
        } catch {
          // ignore
        }
        sendPageJob(job);
        tab.location.href = job.cancelUrl;
        toast("The Exorcist is on its way", { description: "Watch it work in the new tab. The last click waits for you." });
        close();
        return;
      }
      const reply = await askExtension(job);
      if (!reply) toast.error("The extension did not answer", { description: "Open the Possession extension and press Connect, then try again." });
      else if (reply.needsPermission) {
        toast("One more click", { description: `Click the Possession icon in your toolbar and let the Exorcist into ${route.host}.`, duration: 12_000 });
        close();
      } else if (!reply.ok) toast.error("The Exorcist could not leave", { description: reply.reason ?? "The extension refused the job." });
      else {
        toast("The Exorcist is on its way", { description: `A tab opened on ${route.host}. The last click waits for you.` });
        close();
      }
    } finally {
      setBusy(false);
    }
  };

  const known = route?.entry ? distinctPatterns(route.entry.darkPatterns.map((kind) => ({ kind }))) : [];

  return (
    <Dialog open={!!feeder} onOpenChange={(o) => !o && close()}>
      <DialogContent className="sm:max-w-lg" data-testid="exorcist-dispatch">
        {feeder && (
          <>
            <DialogHeader>
              <DialogTitle className="font-display tracking-wide">Send the Exorcist after {feeder.name}?</DialogTitle>
              <DialogDescription>
                {route?.host
                  ? `It opens ${route.host}, walks the cancel flow one visible step at a time, and names every trick it meets. It stops before the final click. That one is yours.`
                  : (
                    <>
                      No cancel page is known for {feeder.name} yet. Add one with{" "}
                      <button
                        type="button"
                        className="font-medium text-ember underline underline-offset-4 hover:text-ember/80"
                        onClick={() => {
                          close();
                          useUi.getState().openSummon({ editId: feeder.id });
                        }}
                      >
                        Edit
                      </button>
                      , or look it up in the{" "}
                      <Link
                        href={`/grimoire?q=${encodeURIComponent(feeder.name)}`}
                        className="font-medium text-ember underline underline-offset-4 hover:text-ember/80"
                        onClick={() => {
                          close();
                          useUi.getState().closeDetails();
                        }}
                        data-testid="exorcist-grimoire-link"
                      >
                        Grimoire
                      </Link>
                      .
                    </>
                  )}
              </DialogDescription>
            </DialogHeader>
            {route?.host && (
              <ul className="space-y-1.5 text-sm text-muted-foreground">
                <li className="flex gap-2">
                  <ShieldCheck className="mt-0.5 size-4 shrink-0 text-ecto" /> It never types into forms or reads your card. It only presses buttons, answers the exit survey, and unticks boxes ticked for you.
                </li>
                <li className="flex gap-2">
                  <Flame className="mt-0.5 size-4 shrink-0 text-blood" /> The final cancel click needs your approval, with a real click.
                </li>
                <li className="flex gap-2">
                  <ScrollText className="mt-0.5 size-4 shrink-0 text-ember" /> The vendor&apos;s confirmation comes back to this House as Evidence.
                </li>
              </ul>
            )}
            {route?.entry && (
              <div className="rounded-lg border border-border bg-muted/30 p-3 text-sm">
                <p>
                  The Grimoire rates this exit <strong>{route.entry.difficulty} of 5</strong>
                  {route.entry.sample ? " (the built-in sample store, nothing is charged)" : ""}.
                </p>
                {known.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {known.map((k) => (
                      <Badge key={k.kind} variant="outline" className="border-blood/40 text-[0.65rem] text-blood">
                        {DARK_PATTERNS[k.kind].label}
                      </Badge>
                    ))}
                  </div>
                )}
              </div>
            )}
            {route?.target && !route.via && (
              <p className="rounded-lg border border-ember/40 bg-ember/10 p-3 text-sm" data-testid="exorcist-needs-extension">
                The Exorcist travels in the Possession browser extension. Without it, it can only enter the sample store.{" "}
                <Link href="/extension" className="underline underline-offset-2" onClick={close}>
                  Set up the extension
                </Link>{" "}
                or{" "}
                <a href={route.target} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                  open the cancel page yourself
                </a>
                .
              </p>
            )}
            {rite?.status === "done" && <p className="text-sm text-muted-foreground">This feeder was already exorcised.</p>}
            <DialogFooter>
              <Button variant="ghost" onClick={close}>
                Not yet
              </Button>
              <Button variant="destructive" disabled={busy || !route?.via || rite?.status === "done"} onClick={() => void send()} data-testid="exorcist-send">
                <Flame /> Send the Exorcist
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function ReturnDialog() {
  const { snapshot, apply } = useHouse();
  const r = useUi((s) => s.exorcistReturn);
  const setReturn = useUi((s) => s.setExorcistReturn);
  const [busy, setBusy] = React.useState(false);
  const p = r ? snapshot.possessions.find((x) => x.id === r.possessionId) : undefined;
  const rite = r && p ? snapshot.rites.find((x) => x.id === (r.riteId ?? riteIdFor(p.id))) : undefined;
  const patterns = r ? distinctPatterns(r.darkPatterns) : [];
  const ev = r && p ? exorcismEvidence(r, p.name) : null;

  const seal = async () => {
    if (!rite) return;
    setBusy(true);
    try {
      const res = await apply({ type: "rite.transition", id: rite.id, to: "done", actor: "human" });
      if (res.ok) setReturn(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={!!r && !!p} onOpenChange={(o) => !o && setReturn(null)}>
      <DialogContent className="sm:max-w-lg" data-testid="exorcist-return">
        {r && p && (
          <>
            <DialogHeader>
              <DialogTitle className="font-display tracking-wide">The Exorcist returns</DialogTitle>
              <DialogDescription>{r.vendor} confirmed the cancellation in its own words. The proof is in Evidence.</DialogDescription>
            </DialogHeader>
            <div className="space-y-3 text-sm">
              {r.reference && (
                <p className="rounded-lg border border-ecto/40 bg-ecto/10 px-3 py-2">
                  Confirmation number <span className="font-mono text-base font-semibold tracking-wider text-ecto" data-testid="exorcist-return-reference">{r.reference}</span>
                </p>
              )}
              {r.confirmationText && <blockquote className="border-l-2 border-border pl-3 text-muted-foreground">&ldquo;{r.confirmationText.slice(0, 220)}{r.confirmationText.length > 220 ? "…" : ""}&rdquo;</blockquote>}
              {patterns.length > 0 && (
                <div>
                  <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-blood">Tricks named on the way out</p>
                  <ul className="space-y-1" data-testid="exorcist-return-patterns">
                    {patterns.map((d) => (
                      <li key={d.kind}>
                        <strong>{DARK_PATTERNS[d.kind].label}.</strong> <span className="text-muted-foreground">{d.kind === "roach_motel" ? `One click to join, ${r.stepCount} steps to leave.` : DARK_PATTERNS[d.kind].why}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <p className="text-xs text-muted-foreground">
                {r.stepCount} steps. You approved the final click{r.approvedAt ? ` at ${new Date(r.approvedAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : ""}. Saved as {ev?.fileName}.
              </p>
            </div>
            <DialogFooter>
              <Button variant="ghost" onClick={() => setReturn(null)}>
                Later
              </Button>
              {rite && rite.status === "review" ? (
                <Button variant="destructive" disabled={busy} onClick={() => void seal()} data-testid="exorcist-seal">
                  <Flame /> Seal the exorcism
                </Button>
              ) : (
                <Link href={rite ? `/dungeon/rites#${rite.id}` : "/dungeon/rites"} className={buttonVariants({ variant: "outline" })} onClick={() => setReturn(null)}>
                  Open the Rites board
                </Link>
              )}
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
