import { beforeEach, describe, expect, it } from "vitest";
import type { Feeder, HouseSnapshot } from "@/lib/domain/types";
import type { HouseRepo } from "@/lib/repo/types";
import { captureRemoval } from "@/lib/domain/ops";

/**
 * Shared contract every HouseRepo must satisfy. Run it against SessionRepo in CI,
 * and against SupabaseRepo manually once a project and keys exist.
 */
export function runRepoContract(name: string, make: () => Promise<HouseRepo>) {
  describe(`HouseRepo contract: ${name}`, () => {
    let repo: HouseRepo;
    beforeEach(async () => {
      repo = await make();
    });

    const must = async (op: Parameters<HouseRepo["apply"]>[0]): Promise<HouseSnapshot> => {
      const r = await repo.apply(op);
      if (!r.ok) throw new Error(r.error);
      return r.snapshot;
    };

    const spotify = (s: HouseSnapshot) => s.possessions.find((p) => p.id === "feeder_spotify") as Feeder;

    it("loads the demo House", async () => {
      const s = await repo.load();
      expect(s.house.name).toBeTruthy();
      expect(s.possessions.length).toBeGreaterThan(5);
    });

    it("creates a feeder, seeds its price history, and marks first summon", async () => {
      const s = await must({
        type: "possession.create",
        input: {
          kind: "feeder",
          subtype: "cloud",
          name: "iCloud+",
          amountMinor: 299,
          currency: "USD",
          cycle: "monthly",
          startedAt: "2026-10-01T00:00:00.000Z",
          priceHistory: [],
        },
      });
      const created = s.possessions[0] as Feeder;
      expect(created.name).toBe("iCloud+");
      expect(created.status).toBe("active");
      expect(created.priceHistory).toEqual([{ at: "2026-10-01T00:00:00.000Z", amountMinor: 299 }]);
      expect(s.house.crossing.firstSummon).toBe(true);
      expect((await repo.load()).possessions[0].id).toBe(created.id);
    });

    it("records a price increase as a mutation", async () => {
      const s = await must({ type: "possession.update", id: "feeder_spotify", patch: { amountMinor: 1199 } });
      const f = spotify(s);
      expect(f.amountMinor).toBe(1199);
      expect(f.priceHistory.at(-1)?.amountMinor).toBe(1199);
      expect(f.priceHistory.length).toBe(2);
      expect(s.activity[0].kind).toBe("mutation");
    });

    it("rejects updates to unknown possessions", async () => {
      const r = await repo.apply({ type: "possession.update", id: "nope", patch: { notes: "x" } });
      expect(r.ok).toBe(false);
    });

    it("deletes a possession and its dependents", async () => {
      const s = await must({ type: "possession.delete", id: "ward_toshiba" });
      expect(s.possessions.find((p) => p.id === "ward_toshiba")).toBeUndefined();
      expect(s.curses).toHaveLength(0);
    });

    it("undoes a delete: the possession, its curse and its evidence links come back", async () => {
      const before = await repo.load();
      const removed = captureRemoval(before, "ward_toshiba")!;
      await must({ type: "possession.delete", id: "ward_toshiba" });
      const s = await must({ type: "possession.restore", removed });
      expect(s.possessions.find((p) => p.id === "ward_toshiba")).toEqual(removed.possession);
      expect(s.curses.map((c) => c.id).sort()).toEqual(removed.curses.map((c) => c.id).sort());
      for (const id of removed.evidenceIds) expect(s.evidence.find((e) => e.id === id)?.possessionId).toBe("ward_toshiba");
      const reloaded = await repo.load();
      expect(reloaded.possessions.some((p) => p.id === "ward_toshiba")).toBe(true);
    });

    it("links evidence to a possession both ways", async () => {
      const s = await must({
        type: "evidence.add",
        evidence: { title: "Spotify receipt", fileName: "r.pdf", mime: "application/pdf", possessionId: "feeder_spotify" },
      });
      expect(s.evidence[0].title).toBe("Spotify receipt");
      expect(spotify(s).evidenceIds).toContain(s.evidence[0].id);
    });

    it("deletes evidence and unlinks it from its possession", async () => {
      const s = await must({ type: "evidence.delete", id: "ev_adobe_receipt" });
      expect(s.evidence.find((e) => e.id === "ev_adobe_receipt")).toBeUndefined();
      const adobe = s.possessions.find((p) => p.id === "feeder_adobe")!;
      expect(adobe.evidenceIds).not.toContain("ev_adobe_receipt");
      expect((await repo.apply({ type: "evidence.delete", id: "ev_adobe_receipt" })).ok).toBe(false);
    });

    it("links loose evidence to a possession", async () => {
      let s = await must({ type: "evidence.add", evidence: { title: "Loose receipt", fileName: "x.pdf", mime: "application/pdf" } });
      const id = s.evidence[0].id;
      s = await must({ type: "evidence.link", evidenceId: id, possessionId: "feeder_netflix" });
      expect(s.evidence.find((e) => e.id === id)?.possessionId).toBe("feeder_netflix");
      expect(s.possessions.find((p) => p.id === "feeder_netflix")!.evidenceIds).toContain(id);
    });

    it("stores ritual state for derived rituals, then updates it", async () => {
      const seed = { label: "Renewal of Spotify Premium", dueAt: "2026-12-01T00:00:00.000Z", category: "money" as const, possessionId: "feeder_spotify" };
      let s = await must({ type: "ritual.setState", ritualId: "derived:feeder_spotify", status: "snoozed", snoozedUntil: "2026-12-05T00:00:00.000Z", seed });
      expect(s.rituals[0]).toMatchObject({ id: "derived:feeder_spotify", status: "snoozed", origin: "derived" });
      s = await must({ type: "ritual.setState", ritualId: "derived:feeder_spotify", status: "done" });
      expect(s.rituals.filter((r) => r.id === "derived:feeder_spotify")).toHaveLength(1);
      expect(s.rituals[0].status).toBe("done");
    });

    it("approves a haunt into a possession", async () => {
      const before = await repo.load();
      const haunt = before.haunts.find((h) => h.id === "haunt_canva")!;
      const s = await must({
        type: "possession.create",
        fromHauntId: haunt.id,
        input: { kind: "feeder", subtype: "software", name: "Canva Pro", amountMinor: haunt.amountMinor!, currency: "USD", cycle: "monthly", startedAt: "2026-11-28T00:00:00.000Z", priceHistory: [] },
      });
      expect(s.haunts.find((h) => h.id === "haunt_canva")?.status).toBe("approved");
    });

    it("keeps the rites board idempotent across intel syncs", async () => {
      const a = await must({ type: "intel.sync" });
      expect(a.rites.length).toBeGreaterThanOrEqual(3);
      const b = await must({ type: "intel.sync" });
      expect(b.rites).toHaveLength(a.rites.length);
    });

    it("refuses to execute an exorcism that was never approved", async () => {
      await must({ type: "intel.sync" });
      const id = "rite:exorcise:feeder_adobe";
      const r = await repo.apply({ type: "rite.transition", id, to: "done", actor: "human" });
      expect(r.ok).toBe(false);
    });

    it("exorcises Adobe into the Graveyard and credits the recovered spend", async () => {
      await must({ type: "intel.sync" });
      const id = "rite:exorcise:feeder_adobe";
      await must({ type: "rite.transition", id, to: "doing", actor: "human" });
      await must({ type: "rite.transition", id, to: "review", actor: "human" });
      const r = await repo.apply({ type: "rite.transition", id, to: "done", actor: "human" });
      if (!r.ok) throw new Error(r.error);
      const adobe = r.snapshot.possessions.find((p) => p.id === "feeder_adobe") as Feeder;
      expect(adobe.status).toBe("defeated");
      expect(adobe.recoveredMinor).toBe(1999 * 12);
      expect(r.events).toEqual([expect.objectContaining({ type: "exorcism.completed", recoveredMinor: 1999 * 12 })]);
      expect(r.snapshot.activity[0].kind).toBe("exorcism");
    });

    it("never lets an agent approve a high-risk rite", async () => {
      await must({ type: "intel.sync" });
      const r = await repo.apply({ type: "rite.transition", id: "rite:exorcise:feeder_adobe", to: "doing", actor: "agent" });
      expect(r.ok).toBe(false);
    });

    it("pauses a rite for an agent question and resumes on answer", async () => {
      await must({ type: "intel.sync" });
      const id = "rite:renew_prep:ward_macbook";
      await must({ type: "rite.ask", id, question: "Which card paid?", options: ["Visa", "Amex"] });
      let s = await must({ type: "rite.answer", id, answer: "Visa" });
      expect(s.rites.find((r) => r.id === id)?.inbox?.answer).toBe("Visa");
      s = await must({ type: "rite.transition", id, to: "doing", actor: "agent" });
      expect(s.rites.find((r) => r.id === id)?.status).toBe("doing");
    });

    it("dismisses, snoozes and clears alerts", async () => {
      let s = await must({ type: "alert.setState", alertId: "ward:ward_macbook", state: "dismissed" });
      expect(s.house.alertStates["ward:ward_macbook"].state).toBe("dismissed");
      s = await must({ type: "alert.setState", alertId: "ward:ward_macbook", state: "clear" });
      expect(s.house.alertStates["ward:ward_macbook"]).toBeUndefined();
    });

    it("records what the user says about usage, and keeps it after a reload", async () => {
      await must({ type: "usage.report", id: "feeder_netflix", answer: "unused" });
      let netflix = (await repo.load()).possessions.find((p) => p.id === "feeder_netflix") as Feeder;
      expect(netflix.usageAttestedAt).toBeTruthy();
      await must({ type: "usage.report", id: "feeder_netflix", answer: "used" });
      netflix = (await repo.load()).possessions.find((p) => p.id === "feeder_netflix") as Feeder;
      expect(netflix).toMatchObject({ lastUsedSource: "manual" });
      expect(netflix.usageAttestedAt).toBeUndefined();
    });

    it("clears every record but keeps the House, and the clearing is persisted", async () => {
      const cleared = await must({ type: "house.clear" });
      expect(cleared.possessions).toHaveLength(0);
      const reloaded = await repo.load();
      expect(reloaded.possessions).toHaveLength(0);
      expect(reloaded.evidence).toHaveLength(0);
      expect(reloaded.house.id).toBe(cleared.house.id);
    });

    it("refuses imports past the plan quota", async () => {
      await must({ type: "house.update", patch: { plan: "basic" } });
      const many = Array.from({ length: 11 }, (_, i) => ({ source: "import" as const, title: `H${i}`, suggestedKind: "feeder" as const }));
      expect((await repo.apply({ type: "haunt.add", haunts: many })).ok).toBe(false);
    });

    it("orders newest activity first", async () => {
      const s = await must({ type: "activity.log", kind: "test", text: "Something moved." });
      expect(s.activity[0].text).toBe("Something moved.");
    });
  });
}
