import { applyOp, defaultContext, type HouseOp, type OpContext, type OpResult } from "@/lib/domain/ops";
import { houseSnapshotSchema, type HouseSnapshot } from "@/lib/domain/types";
import { buildSeed } from "@/lib/seed";
import type { HouseRepo, KeyValueStorage } from "./types";

export const SESSION_STORAGE_KEY = "possession.house.v1";

export class MemoryStorage implements KeyValueStorage {
  private data = new Map<string, string>();
  getItem(key: string) {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.data.set(key, value);
  }
  removeItem(key: string) {
    this.data.delete(key);
  }
}

/**
 * Judge-mode repo. The seeded House lives in browser storage, so judges can poke at it
 * freely, refresh, and hit "Reset demo" to get the story back. No server, no keys.
 */
export class SessionRepo implements HouseRepo {
  readonly kind = "session" as const;
  private cache: HouseSnapshot | null = null;

  constructor(
    private readonly storage: KeyValueStorage,
    private readonly context: () => OpContext = defaultContext,
    private readonly seed: (now: Date) => HouseSnapshot = buildSeed,
  ) {}

  async load(): Promise<HouseSnapshot> {
    if (this.cache) return this.cache;
    const raw = this.storage.getItem(SESSION_STORAGE_KEY);
    if (raw) {
      try {
        const parsed = houseSnapshotSchema.safeParse(JSON.parse(raw));
        if (parsed.success) {
          this.cache = parsed.data;
          return this.cache;
        }
      } catch {
        // fall through to reseed: corrupt storage must never brick the demo
      }
    }
    return this.reset();
  }

  async apply(op: HouseOp): Promise<OpResult> {
    const current = await this.load();
    const result = applyOp(current, op, this.context());
    if (result.ok) this.persist(result.snapshot);
    return result;
  }

  async reset(): Promise<HouseSnapshot> {
    const fresh = this.seed(this.context().now);
    this.persist(fresh);
    return fresh;
  }

  private persist(snapshot: HouseSnapshot) {
    this.cache = snapshot;
    try {
      this.storage.setItem(SESSION_STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
      // Storage full or blocked (private mode): keep working in memory.
    }
  }
}
