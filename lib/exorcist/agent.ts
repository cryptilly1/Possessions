import type { ExorcistJob } from "./protocol";

/** The shape of extension/exorcist.js, the same file Chrome injects into vendor pages. */
export interface ExorcistApi {
  read(doc: Document, win?: Window): {
    patterns: { kind: string; label: string; why: string; text: string; el: Element; key: string }[];
    action: null | { kind: "click" | "uncheck" | "choose"; el: Element; text: string; say: string; final?: boolean };
    confirmation: null | { excerpt: string; reference: string | null };
    paused: boolean;
  };
  summon(opts: {
    job: Pick<ExorcistJob, "id" | "possessionId" | "riteId" | "vendor" | "pace">;
    state?: unknown;
    transport: { save(state: unknown): void; finish(result: unknown): void; home?(): void };
  }): { stop(): void };
  PATTERNS: Record<string, { label: string; why: string }>;
}

export async function loadExorcist(): Promise<ExorcistApi> {
  const mod = (await import("@/extension/exorcist.js")) as unknown as ExorcistApi & { default?: ExorcistApi };
  return mod.default ?? mod;
}

/** The store tab the House opened for one job carries this window name, so no other tab runs it. */
export const exorcistWindowName = (jobId: string) => `possession_exorcist_${jobId}`;
