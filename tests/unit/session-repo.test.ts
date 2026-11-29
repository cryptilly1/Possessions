import { describe, expect, it } from "vitest";
import { MemoryStorage, SESSION_STORAGE_KEY, SessionRepo } from "@/lib/repo/session-repo";
import type { OpContext } from "@/lib/domain/ops";
import { runRepoContract } from "./repo-contract";

const NOW = new Date("2026-11-29T12:00:00.000Z");
let n = 0;
const ctx = (): OpContext => ({ now: NOW, newId: (p) => `${p}_t${++n}` });
const make = async () => new SessionRepo(new MemoryStorage(), ctx);

runRepoContract("SessionRepo", make);

describe("SessionRepo persistence", () => {
  it("survives a reload from the same storage", async () => {
    const storage = new MemoryStorage();
    const a = new SessionRepo(storage, ctx);
    await a.apply({ type: "activity.log", kind: "t", text: "persisted" });
    const b = new SessionRepo(storage, ctx);
    expect((await b.load()).activity[0].text).toBe("persisted");
  });

  it("reset restores the seed", async () => {
    const repo = new SessionRepo(new MemoryStorage(), ctx);
    await repo.apply({ type: "possession.delete", id: "feeder_adobe" });
    const fresh = await repo.reset();
    expect(fresh.possessions.some((p) => p.id === "feeder_adobe")).toBe(true);
    expect((await repo.load()).possessions.some((p) => p.id === "feeder_adobe")).toBe(true);
  });

  it("recovers from corrupt or outdated storage by reseeding", async () => {
    const storage = new MemoryStorage();
    storage.setItem(SESSION_STORAGE_KEY, "{not json");
    expect((await new SessionRepo(storage, ctx).load()).house.name).toBe("The Hollow House");
    storage.setItem(SESSION_STORAGE_KEY, JSON.stringify({ house: {} }));
    expect((await new SessionRepo(storage, ctx).load()).possessions.length).toBeGreaterThan(0);
  });

  it("keeps working when storage throws", async () => {
    const hostile = { getItem: () => null, setItem: () => { throw new Error("quota"); }, removeItem: () => {} };
    const repo = new SessionRepo(hostile, ctx);
    const r = await repo.apply({ type: "activity.log", kind: "t", text: "still works" });
    expect(r.ok).toBe(true);
    expect((await repo.load()).activity[0].text).toBe("still works");
  });
});
