"use client";

import * as React from "react";
import { cue } from "@/lib/haunt/audio";
import { useFx } from "@/lib/haunt/fx-store";
import { toast } from "sonner";
import { useUi } from "@/lib/ui-store";
import type { HouseOp, OpResult } from "@/lib/domain/ops";
import type { HouseSnapshot } from "@/lib/domain/types";
import {
  alertSummary,
  deriveAlerts,
  computeRituals,
  monthlyDrain,
  newProposals,
  vitality,
  formatMoney,
} from "@/lib/engine";
import { createRepo } from "./create-repo";
import type { HouseRepo } from "./types";

type Status = "loading" | "ready" | "error";

interface HouseContextValue {
  status: Status;
  error: string | null;
  snapshot: HouseSnapshot | null;
  /** The clock the engine reasons with. Refreshes every minute. */
  now: Date;
  mode: HouseRepo["kind"] | null;
  apply: (op: HouseOp) => Promise<OpResult>;
  reset: () => Promise<void>;
  reload: () => Promise<void>;
}

const HouseContext = React.createContext<HouseContextValue | null>(null);

export function HouseProvider({ children, repoFactory = createRepo }: { children: React.ReactNode; repoFactory?: () => HouseRepo }) {
  const repoRef = React.useRef<HouseRepo | null>(null);
  const [snapshot, setSnapshot] = React.useState<HouseSnapshot | null>(null);
  const [status, setStatus] = React.useState<Status>("loading");
  const [error, setError] = React.useState<string | null>(null);
  const [now, setNow] = React.useState(() => new Date());

  const syncIntel = React.useCallback(async (repo: HouseRepo, snap: HouseSnapshot): Promise<HouseSnapshot> => {
    if (newProposals(snap, new Date()).length === 0) return snap;
    const r = await repo.apply({ type: "intel.sync" });
    return r.ok ? r.snapshot : snap;
  }, []);

  const [mode, setMode] = React.useState<HouseRepo["kind"] | null>(null);

  const load = React.useCallback(async () => {
    try {
      const repo = (repoRef.current ??= repoFactory());
      const snap = await syncIntel(repo, await repo.load());
      setMode(repo.kind);
      setSnapshot(snap);
      setError(null);
      setStatus("ready");
    } catch (e) {
      setError(e instanceof Error ? e.message : "The House would not open.");
      setStatus("error");
    }
  }, [repoFactory, syncIntel]);

  React.useEffect(() => {
    // Deferred a tick: the repo is created on the client only (it reads browser storage).
    void Promise.resolve().then(load);
  }, [load]);

  React.useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(t);
  }, []);

  const apply = React.useCallback(
    async (op: HouseOp): Promise<OpResult> => {
      const repo = repoRef.current;
      if (!repo) return { ok: false, error: "The House is not open yet." };
      const result = await repo.apply(op);
      if (!result.ok) {
        toast.error(result.error);
        return result;
      }
      let snap = result.snapshot;
      if (op.type !== "intel.sync") snap = await syncIntel(repo, snap);
      setSnapshot(snap);
      setNow(new Date());
      for (const ev of result.events) {
        if (ev.type === "claim.paid") {
          cue.rest();
          const what = { refund: "a refund", replacement: "a replacement", repair: "a repair", credit: "a credit" }[ev.outcome];
          toast.success(`${formatMoney(ev.amountMinor, ev.currency)} came back`, { description: `${ev.name}: ${what}. It is counted in the Graveyard.` });
        }
        if (ev.type === "exorcism.completed") {
          // The scene plays its own sound. With motion off, the sound still marks the moment.
          if (!useFx.getState().exorcise({ possessionId: ev.possessionId, name: ev.name, recoveredMinor: ev.recoveredMinor, currency: ev.currency })) cue.exorcism();
          toast.success(`${ev.name} exorcised`, {
            description: `${formatMoney(ev.recoveredMinor, ev.currency)} a year recovered.`,
            action: { label: "Death certificate", onClick: () => useUi.getState().openCertificate(ev.possessionId) },
            duration: 9000,
          });
        }
      }
      return { ...result, snapshot: snap };
    },
    [syncIntel],
  );

  const reset = React.useCallback(async () => {
    const repo = repoRef.current;
    if (!repo?.reset) return;
    const fresh = await repo.reset();
    setSnapshot(await syncIntel(repo, fresh));
    toast("The demo House has been restored.");
  }, [syncIntel]);

  const reload = React.useCallback(async () => {
    setStatus("loading");
    await load();
  }, [load]);

  const value = React.useMemo<HouseContextValue>(
    () => ({ status, error, snapshot, now, mode, apply, reset, reload }),
    [status, error, snapshot, now, mode, apply, reset, reload],
  );

  return <HouseContext.Provider value={value}>{children}</HouseContext.Provider>;
}

export function useHouseContext(): HouseContextValue {
  const ctx = React.useContext(HouseContext);
  if (!ctx) throw new Error("useHouse must be used inside <HouseProvider>.");
  return ctx;
}

/** The loaded House. Only call below a gate that guarantees `ready` (see <HouseGate>). */
export function useHouse() {
  const ctx = useHouseContext();
  if (!ctx.snapshot) throw new Error("useHouse called before the House finished loading.");
  return { ...ctx, snapshot: ctx.snapshot };
}

/** Everything the engine derives from the House, memoised. */
export function useIntel() {
  const { snapshot, now } = useHouse();
  return React.useMemo(
    () => ({
      drain: monthlyDrain(snapshot),
      vitality: vitality(snapshot, now),
      alerts: deriveAlerts(snapshot, now),
      rituals: computeRituals(snapshot, now),
      get summary() {
        return alertSummary(this.alerts);
      },
    }),
    [snapshot, now],
  );
}
