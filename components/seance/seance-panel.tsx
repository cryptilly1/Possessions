"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import * as React from "react";
import { Mail, ShieldCheck, Unplug } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { ownedPlan, queuedPlan, type PlanProbe } from "@/lib/domain/known-vendor";
import type { SeanceFind } from "@/lib/domain/types";
import { formatDate, formatMoney, usage } from "@/lib/engine";
import { isJudgeMode } from "@/lib/mode";
import { useHouse } from "@/lib/repo/house-provider";
import { classifyMailbox, type SeanceCandidate } from "@/lib/seance/classify";
import { mockMailbox } from "@/lib/seance/mock-mailbox";
import { cn } from "@/lib/utils";
import { FindDrawer, type Standing } from "./find-drawer";

const ERRORS: Record<string, string> = {
  not_configured: "Gmail is not set up on this server yet. Add the Google client ID, secret and redirect URI to .env.local.",
  denied: "You chose not to share your mailbox. Nothing was read.",
  state: "That sign-in could not be verified, so it was discarded. Try connecting again.",
  exchange: "Google did not accept the sign-in. Try connecting again.",
  google: "Google reported a problem. Try connecting again.",
  limit: "You can connect up to 3 mailboxes. Disconnect one first.",
};

type Source = "demo" | "gmail";

interface Mailbox {
  id: string;
  email: string;
}

interface MailboxStatus extends Mailbox {
  status: "ok" | "expired" | "refused" | "rate" | "error";
  scanned: number;
  message?: string;
}

interface ScanBody {
  candidates?: SeanceCandidate[];
  scanned?: number;
  error?: string;
  message?: string;
  accounts?: MailboxStatus[];
}

interface View {
  id: string;
  source: Source;
  finds: SeanceCandidate[];
  scanned: number;
  /** When these were saved, for results brought back from the House. */
  savedAt?: string;
}

/** What is saved with the House: the facts found, never the email subject. */
const toFind = (c: SeanceCandidate): SeanceFind => {
  const { subject, ...rest } = c;
  void subject;
  return rest;
};
const asCandidate = (f: SeanceFind): SeanceCandidate => ({ ...f, subject: "" });

const NO_KEYS: Set<string> = new Set();

export function SeancePanel() {
  const { snapshot, apply, now } = useHouse();
  const params = useSearchParams();
  const router = useRouter();
  const [live, setLive] = React.useState<View | null>(null);
  const [off, setOff] = React.useState<{ id: string; keys: Set<string> }>({ id: "", keys: NO_KEYS });
  // Plans the user chose to add although the House already holds them. Per saved or live result, like `off`.
  const [extra, setExtra] = React.useState<{ id: string; keys: Set<string> }>({ id: "", keys: NO_KEYS });
  const [detailKey, setDetailKey] = React.useState<string | null>(null);
  const [accounts, setAccounts] = React.useState<Mailbox[]>([]);
  const [maxMailboxes, setMaxMailboxes] = React.useState(3);
  const [busy, setBusy] = React.useState(false);
  const [message, setMessage] = React.useState<{ tone: "error" | "info"; text: string } | null>(() => {
    const e = params.get("error");
    return e ? { tone: "error", text: ERRORS[e] ?? "Something went wrong connecting Gmail." } : null;
  });
  const currency = snapshot.house.currency;
  const u = usage(snapshot, now);
  const ticked = snapshot.house.crossing.seanceConnected;
  const stored = isJudgeMode ? undefined : snapshot.house.seance;

  // The latest result is the one on screen. Otherwise the last saved scan comes back, so leaving the page loses nothing.
  const view: View | null = React.useMemo(
    () => live ?? (stored ? { id: stored.scannedAt, source: "gmail", finds: stored.finds.map(asCandidate), scanned: stored.scanned, savedAt: stored.scannedAt } : null),
    [live, stored],
  );
  const viewId = view?.id ?? "";
  const unpicked = off.id === viewId ? off.keys : NO_KEYS;

  const standing = (c: SeanceCandidate): Standing => {
    const probe: PlanProbe = { vendor: c.vendor, amountMinor: c.amountMinor, currency: c.currency, cycle: c.cycle, signals: c.signals, orderRefs: c.orderRefs, dates: c.dates };
    const owned = ownedPlan(snapshot, probe);
    if (owned.state === "same") return { kind: "owned", by: owned.by };
    if (queuedPlan(snapshot, probe)) return { kind: "queued" };
    if (owned.state === "other_plan") return { kind: "other", held: owned.held };
    if (owned.state === "possible") return { kind: "possible", held: owned.held };
    return { kind: "free" };
  };
  const forcedKeys = extra.id === viewId ? extra.keys : NO_KEYS;
  // A plan the House holds is locked, unless the user chose to add it anyway. A plan already waiting in Haunts stays locked.
  const locked = (c: SeanceCandidate) => {
    const k = standing(c).kind;
    return k === "queued" || (k === "owned" && !forcedKeys.has(c.key));
  };
  const offered = (c: SeanceCandidate) => !locked(c);
  const chosen = (view?.finds ?? []).filter((c) => offered(c) && !unpicked.has(c.key));

  const setPicked = (c: SeanceCandidate, on: boolean) => {
    const keys = new Set(unpicked);
    if (on) keys.delete(c.key);
    else keys.add(c.key);
    setOff({ id: viewId, keys });
  };
  const addAnyway = (c: SeanceCandidate) => {
    const keys = new Set(forcedKeys);
    keys.add(c.key);
    setExtra({ id: viewId, keys });
    setPicked(c, true);
  };
  const detail = view?.finds.find((c) => c.key === detailKey) ?? null;

  const loadAccounts = React.useCallback(async (): Promise<Mailbox[]> => {
    if (isJudgeMode) return [];
    try {
      const res = await fetch("/api/seance/accounts", { cache: "no-store" });
      if (!res.ok) return [];
      const body = (await res.json()) as { accounts?: Mailbox[]; max?: number };
      const list = (body.accounts ?? []).filter((a) => typeof a.id === "string" && typeof a.email === "string");
      setAccounts(list);
      if (typeof body.max === "number") setMaxMailboxes(body.max);
      return list;
    } catch {
      return [];
    }
  }, []);

  React.useEffect(() => {
    const t = setTimeout(() => void loadAccounts(), 0); // after mount, not during it
    return () => clearTimeout(t);
  }, [loadAccounts]);

  const scanDemo = () => {
    setMessage(null);
    const box = mockMailbox(now);
    setLive({ id: `demo-${now.getTime()}`, source: "demo", finds: classifyMailbox(box), scanned: box.length });
  };

  const forget = React.useCallback(async () => {
    setLive(null);
    if (snapshot.house.seance) await apply({ type: "house.update", patch: { seance: undefined } });
  }, [apply, snapshot.house.seance]);

  const scanGmail = React.useCallback(async () => {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/seance/scan", { method: "POST" });
      const body = (await res.json().catch(() => ({}))) as ScanBody;
      const left = await loadAccounts();
      if (res.status === 401) {
        setMessage({ tone: "info", text: body.error === "expired" ? "Your Gmail connection expired. Connect again to scan." : "Connect Gmail first, then scan." });
        if (body.error === "expired" && ticked && left.length === 0) await apply({ type: "house.update", patch: { crossing: { ...snapshot.house.crossing, seanceConnected: false } } });
        return;
      }
      if (!res.ok || !body.candidates) return setMessage({ tone: "error", text: body.error === "refused" ? (body.message ?? "Google refused the request.") : (body.error ?? "Could not read the mailbox right now.") });

      const finds = body.candidates.slice(0, 60);
      const scannedAt = new Date().toISOString();
      setLive({ id: scannedAt, source: "gmail", finds, scanned: body.scanned ?? 0 });
      // Keep the finds with the House, so they are still here when you come back.
      const saved = await apply({ type: "house.update", patch: { seance: { scannedAt, scanned: body.scanned ?? 0, finds: finds.map(toFind) } } });
      if (!saved.ok) toast.error("The results could not be saved.", { description: "They stay on screen until you leave this page." });

      // A real connection exists now, so the Crossing step may honestly be ticked.
      if (!ticked) await apply({ type: "house.update", patch: { crossing: { ...snapshot.house.crossing, seanceConnected: true } } });

      const failed = (body.accounts ?? []).filter((a) => a.status !== "ok");
      if (failed.length) {
        setMessage({ tone: "info", text: failed.map((a) => `${a.email}: ${a.status === "expired" ? "connection expired. Connect it again." : (a.message ?? "could not be read.")}`).join(" ") });
      }
    } catch {
      setMessage({ tone: "error", text: "Could not reach the server." });
    } finally {
      setBusy(false);
    }
  }, [apply, loadAccounts, snapshot.house.crossing, ticked]);

  // Returning from Google with a fresh connection: scan straight away, once.
  const autoScanned = React.useRef(false);
  React.useEffect(() => {
    if (!isJudgeMode && params.get("connected") === "1" && !autoScanned.current) {
      autoScanned.current = true;
      router.replace("/seance");
      void Promise.resolve().then(scanGmail);
    }
  }, [params, router, scanGmail]);

  const disconnect = async (mailbox?: Mailbox) => {
    await fetch("/api/seance/disconnect", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(mailbox ? { id: mailbox.id } : {}) });
    const left = await loadAccounts();
    if (left.length === 0) {
      // Nothing is connected any more, so nothing from a mailbox stays saved either.
      await apply({ type: "house.update", patch: { crossing: { ...snapshot.house.crossing, seanceConnected: false }, seance: undefined } });
      setLive(null);
    }
    toast(mailbox ? `${mailbox.email} disconnected` : "Gmail disconnected", { description: "The token was revoked and forgotten." });
  };

  /** The facts a haunt keeps for its review: receipt numbers, dates, mailbox, and how it stands against the House. */
  const notesFor = (c: SeanceCandidate): string[] => {
    const st = standing(c);
    const out: string[] = [];
    out.push(`${c.count} message${c.count === 1 ? "" : "s"} found`);
    if (c.orderRefs.length) out.push(`Receipt numbers: ${c.orderRefs.join(", ")}`);
    if (c.dates.length) out.push(`Dates in the mail: ${c.dates.join(", ")}`);
    if (c.mailboxes.length) out.push(`From: ${c.mailboxes.join(", ")}`);
    if (st.kind === "owned") out.push(`Added as a separate plan: the House already holds one (matched by ${st.by})`);
    if (st.kind === "possible") out.push(`May already be in the House: the mail has no price to tell the plans apart`);
    if (st.kind === "other") out.push(`Another plan: the House holds ${st.held.map((h) => `${h.name} at ${formatMoney(h.amountMinor, h.currency)} ${h.cycle}`).join(", ")}`);
    return out.map((x) => x.slice(0, 200)).slice(0, 8);
  };

  const send = async () => {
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
          // The subject is not kept: only the facts the review needs.
          sourceRef: `Séance${c.mailboxes[0] ? ` (${c.mailboxes[0]})` : ""}`,
          notes: notesFor(c),
        })),
      });
      if (r.ok) {
        toast.success(`${chosen.length} haunt${chosen.length === 1 ? "" : "s"} await judgment`);
        // What was sent is no longer waiting here. Anything left over stays for later.
        const sent = new Set(chosen.map((c) => c.key));
        const rest = (view?.finds ?? []).filter((c) => !sent.has(c.key));
        if (view?.source === "gmail" && snapshot.house.seance) {
          await apply({ type: "house.update", patch: { seance: rest.length ? { ...snapshot.house.seance, finds: rest.map(toFind) } : undefined } });
        }
        setLive(rest.length && view?.source === "gmail" ? { ...view, finds: rest } : null);
      }
    } finally {
      setBusy(false);
    }
  };

  const full = accounts.length >= maxMailboxes;
  const hasMailbox = accounts.length > 0;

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
              {view && (
                <Button variant="ghost" onClick={() => void forget()} disabled={busy} title="Forget the saved results so you can scan again from scratch">
                  Clear saved results
                </Button>
              )}
              {isJudgeMode ? (
                <Button onClick={scanDemo}>{view ? "Open the demo mailbox again" : "Open the demo mailbox"}</Button>
              ) : (
                <>
                  {full ? (
                    <Button variant="outline" disabled title={`You can connect up to ${maxMailboxes} mailboxes. Disconnect one first.`}>
                      Mailboxes full
                    </Button>
                  ) : (
                    <a href="/api/seance/google/start" className={buttonVariants({ variant: hasMailbox ? "outline" : "default" })}>
                      {hasMailbox ? "Connect another mailbox" : "Connect Gmail"}
                    </a>
                  )}
                  <Button onClick={() => void scanGmail()} disabled={busy || !hasMailbox} variant={hasMailbox ? "default" : "outline"}>
                    {busy ? "Reading…" : view ? "Scan again" : accounts.length > 1 ? `Scan ${accounts.length} mailboxes` : "Scan my mailbox"}
                  </Button>
                </>
              )}
            </div>
          </div>

          {!isJudgeMode && hasMailbox && (
            <ul className="flex flex-wrap gap-2" aria-label="Connected mailboxes" data-testid="seance-mailboxes">
              {accounts.map((a) => (
                <li key={a.id} className="flex items-center gap-1 rounded-full border border-border bg-muted/40 py-0.5 pl-3 pr-1 text-xs">
                  <span className="max-w-[16rem] truncate">{a.email}</span>
                  <Button variant="ghost" size="icon-sm" aria-label={`Disconnect ${a.email}`} onClick={() => void disconnect(a)}>
                    <Unplug />
                  </Button>
                </li>
              ))}
              <li className="self-center text-xs text-muted-foreground">
                {accounts.length} of {maxMailboxes} connected
              </li>
            </ul>
          )}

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
              <li>Only sender, subject, date and the text of mail that looks like a bill, plus a PDF receipt attached to it. Other attachments are never read.</li>
              <li>Read-only access. It cannot send, delete or change anything.</li>
              <li>Sorted by fixed rules on our server. No AI model sees your email.</li>
              <li>Your mail is never stored. Its text is read in memory for the price and dates, then dropped. Access tokens last under an hour and can be revoked here. You can connect up to {maxMailboxes} mailboxes, and they need not be the one you sign in with.</li>
              <li>The subscriptions found (company, price, dates and receipt numbers, never email text or subject lines) are saved with your House so they are still here when you come back. Clear them any time.</li>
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

      {view && (
        <section aria-labelledby="found-h" className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="found-h" className="font-display text-lg tracking-wide">
              {view.finds.length === 0 ? "Nothing found" : `${view.finds.length} possible subscription${view.finds.length === 1 ? "" : "s"}`}
            </h2>
            <p className="text-xs text-muted-foreground" data-testid="seance-summary">
              Looked at {view.scanned} message{view.scanned === 1 ? "" : "s"} {view.source === "demo" ? "in the demo mailbox" : "in Gmail"}
              {view.savedAt ? `, saved ${formatDate(view.savedAt)}` : ""}. Imports this month: {u.imports.used} of {u.imports.limit}.
            </p>
          </div>

          {view.finds.length === 0 ? (
            <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">No recurring bills were found in the mail that looks like billing.</p>
          ) : (
            <>
              <ul className="divide-y divide-border rounded-lg border border-border bg-card" data-testid="seance-candidates">
                {view.finds.map((c, i) => {
                  const st = standing(c);
                  const known =
                    st.kind === "owned" ? (forcedKeys.has(c.key) ? "added anyway" : "already in the House") : st.kind === "queued" ? "already waiting as a haunt" : st.kind === "possible" ? "maybe already in the House" : null;
                  const held = st.kind === "other" ? st.held[0] : undefined;
                  return (
                    <li key={c.key} className="flex items-start gap-3 px-3 py-3 text-sm" data-testid={`candidate-${c.vendor}`}>
                      <input
                        type="checkbox"
                        id={`seance-${i}`}
                        className="mt-1 size-4 accent-[var(--blood)]"
                        checked={offered(c) && !unpicked.has(c.key)}
                        disabled={locked(c)}
                        onChange={(e) => setPicked(c, e.target.checked)}
                      />
                      <label htmlFor={`seance-${i}`} className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="font-medium">{c.vendor}</span>
                          <Badge variant="outline" className={cn("text-[0.6rem] uppercase tracking-wider", c.confidence === "high" ? "border-ecto/50 text-ecto" : "text-muted-foreground")}>
                            {c.confidence} confidence
                          </Badge>
                          {known && <span className="text-xs text-muted-foreground">· {known}</span>}
                          {st.kind === "possible" && <span className="text-xs text-muted-foreground">· no price in the mail to tell plans apart</span>}
                          {held && (
                            <span className="text-xs text-muted-foreground">
                              · another plan: the House already holds {held.name} at {formatMoney(held.amountMinor, held.currency)} {held.cycle}
                            </span>
                          )}
                        </span>
                        <span className="block text-xs text-muted-foreground">{c.reason}</span>
                        {c.subject && (
                          <span className="block truncate text-xs italic text-muted-foreground" title="Subject line of the email, shown as plain text">
                            “{c.subject}”
                          </span>
                        )}
                        {c.mailboxes.length > 0 && (accounts.length > 1 || c.mailboxes.length > 1) && <span className="block truncate text-xs text-muted-foreground">from {c.mailboxes.join(", ")}</span>}
                      </label>
                      <span className="whitespace-nowrap text-right tabular-nums">
                        {c.amountMinor ? formatMoney(c.amountMinor, c.currency ?? currency) : "Unknown"}
                        {c.cycle && <span className="block text-xs text-muted-foreground">{c.cycle}</span>}
                      </span>
                      <Button variant="ghost" size="sm" className="shrink-0" onClick={() => setDetailKey(c.key)} aria-label={`Details for ${c.vendor}`} data-testid={`details-${c.vendor}`}>
                        Details
                      </Button>
                    </li>
                  );
                })}
              </ul>
              <div className="flex flex-wrap items-center justify-end gap-3">
                <Link href="/haunts" className="text-xs text-muted-foreground underline underline-offset-2">
                  Open haunts
                </Link>
                <Button onClick={() => void send()} disabled={busy || chosen.length === 0}>
                  Send {chosen.length} to Haunts
                </Button>
              </div>
            </>
          )}
          {detail && (
            <FindDrawer
              find={detail}
              standing={standing(detail)}
              included={offered(detail) && !unpicked.has(detail.key)}
              forced={forcedKeys.has(detail.key)}
              currency={currency}
              onInclude={(on) => setPicked(detail, on)}
              onAddAnyway={() => addAnyway(detail)}
              onClose={() => setDetailKey(null)}
            />
          )}
        </section>
      )}
    </div>
  );
}
