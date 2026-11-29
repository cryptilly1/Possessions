import { describe, expect, it } from "vitest";
import type { OpContext } from "@/lib/domain/ops";
import { SupabaseRepo } from "@/lib/repo/supabase-repo";
import { fakeSupabase } from "./fake-supabase";
import { runRepoContract } from "./repo-contract";

const NOW = new Date("2026-11-29T12:00:00.000Z");
let n = 0;
const ctx = (): OpContext => ({ now: NOW, newId: (p) => `${p}_s${++n}` });

// The contract expects the demo story, so each repo starts from "Load demo House".
runRepoContract("SupabaseRepo (fake client)", async () => {
  const { client } = fakeSupabase();
  const repo = new SupabaseRepo(client, ctx);
  await repo.loadDemo();
  return repo;
});

describe("SupabaseRepo", () => {
  it("creates an empty House on first sign-in", async () => {
    const { client, tables } = fakeSupabase();
    const s = await new SupabaseRepo(client, ctx).load();
    expect(s.possessions).toHaveLength(0);
    expect(tables.get("houses")).toHaveLength(1);
    expect(s.house.id).toBe(tables.get("houses")![0].id);
  });

  it("persists across a fresh repo instance (a reload)", async () => {
    const { client } = fakeSupabase();
    const a = new SupabaseRepo(client, ctx);
    await a.loadDemo();
    await a.apply({ type: "possession.delete", id: "feeder_adobe" });
    const b = await new SupabaseRepo(client, ctx).load();
    expect(b.possessions.some((p) => p.id === "feeder_adobe")).toBe(false);
    expect(b.possessions.some((p) => p.id === "feeder_netflix")).toBe(true);
    expect(b.house.name).toBe("My House");
  });

  it("writes only what changed", async () => {
    const { client, tables } = fakeSupabase();
    const repo = new SupabaseRepo(client, ctx);
    await repo.loadDemo();
    const before = JSON.stringify(tables.get("evidence"));
    await repo.apply({ type: "possession.update", id: "feeder_spotify", patch: { notes: "family plan" } });
    expect(JSON.stringify(tables.get("evidence"))).toBe(before);
    const row = tables.get("possessions")!.find((r) => r.id === "feeder_spotify")!;
    expect((row.data as { notes: string }).notes).toBe("family plan");
  });

  it("fails closed when signed out", async () => {
    const { client } = fakeSupabase("");
    await expect(new SupabaseRepo(client, ctx).load()).rejects.toThrow("Not signed in");
  });

  it("skips invalid rows instead of crashing", async () => {
    const { client, tables } = fakeSupabase();
    const repo = new SupabaseRepo(client, ctx);
    await repo.loadDemo();
    tables.get("possessions")!.push({ house_id: "x", id: "bad", data: { kind: "nonsense" } });
    const s = await new SupabaseRepo(client, ctx).load();
    expect(s.possessions.some((p) => p.id === "bad")).toBe(false);
    expect(s.possessions.length).toBeGreaterThan(5);
  });
});
