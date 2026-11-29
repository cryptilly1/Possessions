import type { SupabaseClient } from "@supabase/supabase-js";

type Row = Record<string, unknown>;
type Filter = { col: string; op: "eq" | "in"; val: unknown };

/**
 * A tiny in-memory stand-in for the slice of supabase-js that SupabaseRepo uses.
 * It exists so the diff-and-persist logic is tested without a live project.
 * It does NOT model RLS: that is verified manually against a real project with two accounts.
 */
export function fakeSupabase(userId = "user-1") {
  const tables = new Map<string, Row[]>();
  let seq = 0;
  const rows = (t: string) => {
    if (!tables.has(t)) tables.set(t, []);
    return tables.get(t)!;
  };

  const matches = (r: Row, filters: Filter[]) =>
    filters.every((f) => (f.op === "eq" ? r[f.col] === f.val : (f.val as unknown[]).includes(r[f.col])));

  function builder(table: string) {
    const state: {
      op: "select" | "insert" | "update" | "upsert" | "delete";
      filters: Filter[];
      payload?: unknown;
      opts?: { onConflict?: string };
      single?: "single" | "maybe";
      returning?: boolean;
    } = { op: "select", filters: [] };

    const run = (): { data: unknown; error: { message: string } | null } => {
      const t = rows(table);
      switch (state.op) {
        case "select": {
          const found = t.filter((r) => matches(r, state.filters));
          if (state.single === "maybe") return { data: found[0] ?? null, error: null };
          if (state.single === "single") return found[0] ? { data: found[0], error: null } : { data: null, error: { message: "no rows" } };
          return { data: found, error: null };
        }
        case "insert": {
          const row = { id: `uuid-${++seq}`, created_at: new Date().toISOString(), ...(state.payload as Row) };
          t.push(row);
          return { data: state.single ? row : [row], error: null };
        }
        case "update": {
          for (const r of t) if (matches(r, state.filters)) Object.assign(r, state.payload);
          return { data: null, error: null };
        }
        case "upsert": {
          const keys = (state.opts?.onConflict ?? "id").split(",");
          for (const incoming of state.payload as Row[]) {
            const hit = t.find((r) => keys.every((k) => r[k] === incoming[k]));
            if (hit) Object.assign(hit, incoming);
            else t.push({ ...incoming });
          }
          return { data: null, error: null };
        }
        case "delete": {
          const keep = t.filter((r) => !matches(r, state.filters));
          tables.set(table, keep);
          return { data: null, error: null };
        }
      }
    };

    const api = {
      select: () => {
        if (state.op !== "select") state.returning = true;
        return api;
      },
      insert: (payload: Row) => ((state.op = "insert"), (state.payload = payload), api),
      update: (payload: Row) => ((state.op = "update"), (state.payload = payload), api),
      upsert: (payload: Row[], opts?: { onConflict?: string }) => ((state.op = "upsert"), (state.payload = payload), (state.opts = opts), api),
      delete: () => ((state.op = "delete"), api),
      eq: (col: string, val: unknown) => (state.filters.push({ col, op: "eq", val }), api),
      in: (col: string, val: unknown[]) => (state.filters.push({ col, op: "in", val }), api),
      order: () => api,
      limit: () => api,
      single: () => ((state.single = "single"), api),
      maybeSingle: () => ((state.single = "maybe"), api),
      then: (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) => {
        try {
          return Promise.resolve(run()).then(resolve, reject);
        } catch (e) {
          return Promise.reject(e).then(resolve, reject);
        }
      },
    };
    return api;
  }

  const client = {
    auth: { getUser: async () => ({ data: { user: userId ? { id: userId } : null }, error: null }) },
    from: (table: string) => builder(table),
  };
  return { client: client as unknown as SupabaseClient, tables };
}
