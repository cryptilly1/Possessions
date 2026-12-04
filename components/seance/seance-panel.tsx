"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import * as React from "react";
import { Mail, ShieldCheck, Unplug } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ownedVendor, queuedVendor } from "@/lib/domain/known-vendor";
import { formatMoney, usage } from "@/lib/engine";
import { isJudgeMode } from "@/lib/mode";
import { useHouse } from "@/lib/repo/house-provider";
import { classifyMailbox, type SeanceCandidate } from "@/lib/seance/classify";
import { mockMailbox } from "@/lib/seance/mock-mailbox";
import { cn } from "@/lib/utils";

const ERRORS: Record<string, string> = {
  not_configured: "Gmail is not set up on this server yet. Add the Google client ID, secret and redirect URI to .env.local.",
  denied: "You chose not to share your mailbox. Nothing was read.",
  state: "That sign-in could not be verified, so it was discarded. Try connecting again.",
  exchange: "Google did not accept the sign-in. Try connecting again.",
  google: "Google reported a problem. Try connecting again.",
};

type Source = "demo" | "gmail";

export function SeancePanel() {
  const { snapshot, apply, now } = useHouse();
  const params = useSearchParams();
  const router = useRouter();
  const [candidates, setCandidates] = React.useState<SeanceCandidate[] | null>(null);
  const [source, setSource] = React.useState<Source | null>(null);
  const [scanned, setScanned] = React.useState(0);
  const [picked, setPicked] = React.useState<Set<string>>(new Set());
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState<{ tone: "error" | "info"; text: string } | null>(() => {
    const e = params.get("error");
    return e ? { tone: "error", text: ERRORS[e] ?? "Something went wrong connecting Gmail." } : null;
  });
  const currency = snapshot.house.currency;
  const u = usage(snapshot, now);
  const connected = snapshot.house.crossing.seanceConnected;

  const show = React.useCallback(
    (list: SeanceCandidate[], from: Source, n: number) => {
      setCandidates(list);
      setSource(from);
      setScanned(n);
      setPicked(new Set(list.filter((c) => !ownedVendor(snapshot, c.vendor) && !queuedVendor(snapshot, c.vendor)).map((c) => c.vendor)));
    },
    [snapshot],
  );

  const scanDemo = () => {
    setMessage(null);
    const box = mockMailbox(now);
    show(classifyMailbox(box), "demo", box.length);
  };

  const scanGmail = React.useCallback(async () => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/seance/scan", { method: "POST" });
      const body = (await res.json().catch(() => ({}))) as { candidates?: SeanceCandidate[]; scanned?: number; error?: string; message?: string };
      if (res.status === 401) {
        setMessage({ tone: "info", text: body.error === "expired" ? "Your Gmail connection expired. Connect again to scan." : "Connect Gmail first, then scan." });
        if (body.error === "expired" && connected) await apply({ type: "house.update", patch: { crossing: { ...snapshot.house.crossing, seanceConnected: false } } });
        return;
      }
      if (!res.ok || !body.candidates) return setMessage({ tone: "error", text: body.error === "refused" ? (body.message ?? "Google refused the request.") : (body.error ?? "Could not read the mailbox right now.") });
      show(body.candidates, "gmail", body.scanned ?? 0);
      // A real connection exists now, so the Crossing step may honestly be ticked.
      if (!connected) await apply({ type: "house.update", patch: { crossing: { ...snapshot.house.crossing, seanceConnected: true } } });
    } catch {
      setMessage({ tone: "error", text: "Could not reach the server." });
    } finally {
      setBusy(false);
    }
  }, [apply, connected, show, snapshot.house.crossing]);

  // Returning from Google with a fresh connection: scan straight away, once.
  const autoScanned = React.useRef(false);
  React.useEffect(() => {
    if (!isJudgeMode && params.get("connected") === "1" && !autoScanned.current) {
      autoScanned.current = true;
      router.replace("/seance");
      void Promise.resolve().then(scanGmail);
    }
  }, [params, router, scanGmail]);

  const disconnect = async () => {
    await fetch("/api/seance/disconnect", { method: "POST" });
    await apply({ type: "house.update", patch: { crossing: { ...snapshot.house.crossing, seanceConnected: false } } });
    setCandidates(null);
    setSource(null);
    toast("Gmail disconnected", { description: "The token was revoked and forgotten." });
  };

  const send = async () => {
    const chosen = (candidates ?? []).filter((c) => picked.has(c.vendor));
    if (!chosen.length) return;
    setBusy(true);
    try {
      const r = await apply({
        type: "haunt.add",
        haunts: chosen.map((c) => ({
          source: "seance" as const,
          title: `${c.vendor}: ${c.reason}`,
          vendor: c.vendor,
          amountMinor: c.amountMinor,
          currency: c.currency ?? currency,
          cycle: c.cycle,
          suggestedKind: "feeder" as const,
          sourceRef: `Email: ${c.subject}`,
        })),
      });
      if (r.ok) {
        toast.success(`${chosen.length} haunt${chosen.length === 1 ? "" : "s"} await judgment`);
        setCandidates(null);
        setPicked(new Set());
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <Card>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="max-w-xl">
              <h2 className="flex items-center gap-2 font-display text-lg tracking-wide">
                <Mail className="size-5 text-spectre" /> Look through a mailbox
              </h2>
              <p className="text-sm text-muted-foreground">
                Receipts and renewal notices reveal subscriptions you forgot. The Séance finds them and sends them to Haunts. You decide what comes in.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {isJudgeMode ? (
                <Button onClick={scanDemo}>Open the demo mailbox</Button>
              ) : (
                <>
                  <a href="/api/seance/google/start" className={buttonVariants({ variant: connected ? "outline" : "default" })}>
                    {connected ? "Reconnect Gmail" : "Connect Gmail"}
                  </a>
                  <Button onClick={() => void scanGmail()} disabled={busy} variant={connected ? "default" : "outline"}>
                    {busy ? "Reading…" : "Scan my mailbox"}
                  </Button>
                  {connected && (
                    <Button variant="ghost" size="sm" onClick={() => void disconnect()}>
                      <Unplug /> Disconnect
                    </Button>
                  )}
                </>
              )}
            </div>
          </div>

          {isJudgeMode && (
            <p role="note" className="rounded-md border border-spectre/40 bg-spectre/10 px-3 py-2 text-sm text-spectre">
              This is a built-in demo mailbox. No real email is read, and nothing here counts as a connection. Run Possession locally to connect Gmail.
            </p>
          )}

          <div className="rounded-lg border border-border bg-muted/30 p-3 text-sm">
            <p className="mb-1 flex items-center gap-1.5 font-medium">
              <ShieldCheck className="size-4 text-ecto" /> What this reads
            </p>
            <ul className="list-disc space-y-0.5 pl-5 text-xs text-muted-foreground">
              <li>Only sender, subject, date and Gmail&apos;s short preview of mail that looks like a bill. Never full messages.</li>
              <li>Read-only access. It cannot send, delete or change anything.</li>
              <li>Sorted by fixed rules on our server. No AI model sees your email.</li>
              <li>Nothing from your mailbox is stored. The access token lasts under an hour and can be revoked here.</li>
              <li>Scans run when you ask. Automatic scans arrive with the Pro plan and are not built yet.</li>
            </ul>
          </div>

          {message && (
            <p role={message.tone === "error" ? "alert" : "status"} className={cn("rounded-md border px-3 py-2 text-sm", message.tone === "error" ? "border-blood/40 bg-blood/10 text-blood" : "border-border bg-muted text-foreground")}>
              {message.text}
            </p>
          )}
        </CardContent>
      </Card>

      {candidates && (
        <section aria-labelledby="found-h" className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="found-h" className="font-display text-lg tracking-wide">
              {candidates.length === 0 ? "Nothing found" : `${candidates.length} possible subscription${candidates.length === 1 ? "" : "s"}`}
            </h2>
            <p className="text-xs text-muted-foreground" data-testid="seance-summary">
              Looked at {scanned} message{scanned === 1 ? "" : "s"} {source === "demo" ? "in the demo mailbox" : "in Gmail"}. Imports this month: {u.imports.used} of {u.imports.limit}.
            </p>
          </div>

          {candidates.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">No recurring bills were found in the mail that looks like billing.</p>
          ) : (
            <>
              <ul className="divide-y divide-border rounded-lg border border-border bg-card" data-testid="seance-candidates">
                {candidates.map((c) => {
                  const known = ownedVendor(snapshot, c.vendor) ? "already in the House" : queuedVendor(snapshot, c.vendor) ? "already waiting as a haunt" : null;
                  return (
                    <li key={c.vendor} className="flex items-start gap-3 px-3 py-3 text-sm" data-testid={`candidate-${c.vendor}`}>
                      <input
                        type="checkbox"
                        id={`seance-${c.vendor}`}
                        className="mt-1 size-4 accent-[var(--blood)]"
                        checked={picked.has(c.vendor)}
                        disabled={!!known}
                        onChange={(e) =>
                          setPicked((p) => {
                            const n = new Set(p);
                            if (e.target.checked) n.add(c.vendor);
                            else n.delete(c.vendor);
                            return n;
                          })
                        }
                      />
                      <label htmlFor={`seance-${c.vendor}`} className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">{c.vendor}</span>
                          <Badge variant="outline" className={cn("text-[0.6rem] uppercase tracking-wider", c.confidence === "high" ? "border-ecto/50 text-ecto" : "text-muted-foreground")}>
                            {c.confidence} confidence
                          </Badge>
                          {known && <span className="text-xs text-muted-foreground">· {known}</span>}
                        </span>
                        <span className="block text-xs text-muted-foreground">{c.reason}</span>
                        <span className="block truncate text-xs italic text-muted-foreground" title="Subject line of the email, shown as plain text">
                          “{c.subject}”
                        </span>
                      </label>
                      <span className="whitespace-nowrap text-right tabular-nums">
                        {c.amountMinor ? formatMoney(c.amountMinor, c.currency ?? currency) : "Unknown"}
                        {c.cycle && <span className="block text-xs text-muted-foreground">{c.cycle}</span>}
                      </span>
                    </li>
                  );
                })}
              </ul>
              <div className="flex items-center justify-end gap-3">
                <Link href="/haunts" className="text-xs text-muted-foreground underline underline-offset-2">
                  Open haunts
                </Link>
                <Button onClick={() => void send()} disabled={busy || picked.size === 0}>
                  Send {picked.size} to Haunts
                </Button>
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
}
