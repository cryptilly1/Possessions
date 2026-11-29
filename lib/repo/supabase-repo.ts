import type { SupabaseClient } from "@supabase/supabase-js";
import type { ZodType } from "zod";
import { applyOp, defaultContext, type HouseOp, type OpContext, type OpResult } from "@/lib/domain/ops";
import {
  activitySchema,
  curseSchema,
  evidenceSchema,
  haunt,
  houseSchema,
  possessionSchema,
  riteSchema,
  ritualSchema,
  type HouseSnapshot,
} from "@/lib/domain/types";
import { buildSeed, emptyHouse, rehome } from "@/lib/seed";
import type { HouseRepo } from "./types";

/** Entity collections stored as (house_id, id, data) rows. */
const COLLECTIONS = [
  { table: "possessions", key: "possessions", schema: possessionSchema },
  { table: "evidence", key: "evidence", schema: evidenceSchema },
  { table: "rituals", key: "rituals", schema: ritualSchema },
  { table: "curses", key: "curses", schema: curseSchema },
  { table: "haunts", key: "haunts", schema: haunt },
  { table: "rites", key: "rites", schema: riteSchema },
  { table: "activity", key: "activity", schema: activitySchema },
] as const satisfies readonly {
  table: string;
  key: keyof HouseSnapshot;
  schema: ZodType;
}[];

type Row = { id: string; data: unknown };

function check<T>(res: { data: T | null; error: { message: string } | null }, what: string): T {
  if (res.error) throw new Error(`${what}: ${res.error.message}`);
  return res.data as T;
}

/**
 * Local-mode repo backed by Supabase. Operations run through the same pure reducer as the session repo,
 * then the difference between the old and new snapshot is written as upserts and deletes.
 * Row Level Security (see supabase/migrations/0001_init.sql) restricts every row to the House owner.
 */
export class SupabaseRepo implements HouseRepo {
  readonly kind = "supabase" as const;
  private cache: HouseSnapshot | null = null;

  constructor(
    private readonly db: SupabaseClient,
    private readonly context: () => OpContext = defaultContext,
  ) {}

  async load(): Promise<HouseSnapshot> {
    if (this.cache) return this.cache;
    const { data: auth } = await this.db.auth.getUser();
    const uid = auth.user?.id;
    if (!uid) throw new Error("Not signed in.");

    const existing = check(
      await this.db.from("houses").select("id, data").eq("owner_id", uid).order("created_at").limit(1).maybeSingle(),
      "load house",
    ) as { id: string; data: unknown } | null;

    let houseId: string;
    let houseData: unknown;
    if (existing) {
      houseId = existing.id;
      houseData = existing.data;
    } else {
      const fresh = emptyHouse("pending", "My House", this.context().now);
      const { id: _drop, ...rest } = fresh.house;
      void _drop;
      const created = check(
        await this.db.from("houses").insert({ owner_id: uid, data: rest }).select("id").single(),
        "create house",
      ) as { id: string };
      houseId = created.id;
      houseData = rest;
    }

    const house = houseSchema.parse({ ...(houseData as object), id: houseId });
    const snapshot: HouseSnapshot = {
      house,
      possessions: [],
      evidence: [],
      rituals: [],
      curses: [],
      haunts: [],
      rites: [],
      activity: [],
    };

    await Promise.all(
      COLLECTIONS.map(async ({ table, key, schema }) => {
        const rows = (check(
          await this.db.from(table).select("id, data").eq("house_id", houseId),
          `load ${table}`,
        ) ?? []) as Row[];
        const parsed = [];
        for (const row of rows) {
          const r = schema.safeParse(row.data);
          if (r.success) parsed.push(r.data);
          else console.warn(`Skipping invalid ${table} row ${row.id}`);
        }
        (snapshot as unknown as Record<string, unknown>)[key] = parsed;
      }),
    );
    // Newest first, matching the session repo.
    snapshot.activity.sort((a, b) => b.at.localeCompare(a.at));

    this.cache = snapshot;
    return snapshot;
  }

  async apply(op: HouseOp): Promise<OpResult> {
    const prev = await this.load();
    const result = applyOp(prev, op, this.context());
    if (!result.ok) return result;
    try {
      await this.persistDiff(prev, result.snapshot);
    } catch (e) {
      this.cache = null; // force a clean reload so we never show unsaved state
      return { ok: false, error: e instanceof Error ? e.message : "Could not save." };
    }
    this.cache = result.snapshot;
    return result;
  }

  /** Replace the House contents with the demo story (local mode "Load demo House"). */
  async loadDemo(): Promise<HouseSnapshot> {
    const prev = await this.load();
    const demo = rehome(buildSeed(this.context().now), prev.house.id);
    const next: HouseSnapshot = { ...demo, house: { ...demo.house, name: prev.house.name, plan: prev.house.plan } };
    await this.persistDiff(prev, next);
    this.cache = next;
    return next;
  }

  private async persistDiff(prev: HouseSnapshot, next: HouseSnapshot) {
    const houseId = next.house.id;

    if (JSON.stringify(prev.house) !== JSON.stringify(next.house)) {
      const { id: _id, ...data } = next.house;
      void _id;
      check(
        await this.db.from("houses").update({ data, updated_at: new Date().toISOString() }).eq("id", houseId),
        "save house",
      );
    }

    for (const { table, key } of COLLECTIONS) {
      const before = new Map((prev[key] as { id: string }[]).map((x) => [x.id, JSON.stringify(x)]));
      const after = next[key] as { id: string }[];
      const afterIds = new Set(after.map((x) => x.id));

      const changed = after.filter((x) => before.get(x.id) !== JSON.stringify(x));
      const removed = [...before.keys()].filter((id) => !afterIds.has(id));

      if (changed.length) {
        check(
          await this.db.from(table).upsert(
            changed.map((x) => ({ house_id: houseId, id: x.id, data: x, updated_at: new Date().toISOString() })),
            { onConflict: "house_id,id" },
          ),
          `save ${table}`,
        );
      }
      if (removed.length) {
        check(await this.db.from(table).delete().eq("house_id", houseId).in("id", removed), `delete ${table}`);
      }
    }
  }
}
