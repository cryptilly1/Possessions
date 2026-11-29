import type { HouseOp, OpResult } from "@/lib/domain/ops";
import type { HouseSnapshot } from "@/lib/domain/types";

/**
 * The seam between the UI and wherever a House lives.
 * judge mode -> SessionRepo (seed + browser storage). local mode -> SupabaseRepo.
 * The UI never knows which one it is talking to.
 */
export interface HouseRepo {
  readonly kind: "session" | "supabase";
  load(): Promise<HouseSnapshot>;
  apply(op: HouseOp): Promise<OpResult>;
  /** Restore the demo House. Only meaningful for session repos. */
  reset?(): Promise<HouseSnapshot>;
}

/** The slice of the Web Storage API we need, so tests can inject an in-memory one. */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}
