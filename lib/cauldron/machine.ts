import type { ExtractedFields } from "@/lib/domain/types";

/**
 * The Cauldron Rite, as a state machine. The visuals are driven by this, and the machine is driven by the
 * real extraction request, so the ritual is never a fake progress bar: the pot stirs while the document is
 * actually being read, and for a minimum time so a fast answer never flashes by.
 *
 *   closed -> dragging -> absorbing -> stirring -> emitting -> form
 *                                  \-> error -> (retry -> absorbing | manual -> form)
 */
export type Phase = "closed" | "dragging" | "absorbing" | "stirring" | "emitting" | "form" | "error";

export interface FileMeta {
  name: string;
  size: number;
  type: string;
}

export interface CauldronState {
  phase: Phase;
  file: FileMeta | null;
  fields: ExtractedFields | null;
  source: "vision" | "text" | "mock" | null;
  error: string | null;
  /** The extraction request has finished (either way). */
  extractionDone: boolean;
  /** The pot has stirred for at least the minimum time. */
  stirElapsed: boolean;
  /** Bumped on every drop or retry so late responses from an old request are ignored. */
  attempt: number;
}

export type CauldronEvent =
  | { type: "DRAG_ENTER" }
  | { type: "DRAG_LEAVE" }
  | { type: "DROP"; file: FileMeta }
  | { type: "ABSORB_DONE" }
  | { type: "STIR_ELAPSED" }
  | { type: "EXTRACT_OK"; attempt: number; fields: ExtractedFields; source: "vision" | "text" | "mock" }
  | { type: "EXTRACT_FAIL"; attempt: number; error: string }
  | { type: "EMIT_DONE" }
  | { type: "SKIP" }
  | { type: "MANUAL" }
  | { type: "RETRY" }
  | { type: "CLOSE" };

export const initialState: CauldronState = {
  phase: "closed",
  file: null,
  fields: null,
  source: null,
  error: null,
  extractionDone: false,
  stirElapsed: false,
  attempt: 0,
};

/** Number of gems that will fly out: one per extracted field. */
export const gemCount = (f: ExtractedFields | null) => (f ? Object.keys(f).filter((k) => k !== "suggestedKind" && k !== "currency").length : 0);

const startAttempt = (s: CauldronState, file: FileMeta | null): CauldronState => ({
  ...s,
  phase: "absorbing",
  file,
  fields: null,
  source: null,
  error: null,
  extractionDone: false,
  stirElapsed: false,
  attempt: s.attempt + 1,
});

/** After stirring, move on only when both the pot has stirred long enough and the answer is in. */
function settle(s: CauldronState): CauldronState {
  if (s.phase !== "stirring" || !s.stirElapsed || !s.extractionDone) return s;
  if (s.error) return { ...s, phase: "error" };
  return { ...s, phase: gemCount(s.fields) > 0 ? "emitting" : "form" };
}

export function cauldronReducer(s: CauldronState, e: CauldronEvent): CauldronState {
  switch (e.type) {
    case "CLOSE":
      return { ...initialState, attempt: s.attempt };

    case "DRAG_ENTER":
      return s.phase === "closed" ? { ...s, phase: "dragging" } : s;

    case "DRAG_LEAVE":
      return s.phase === "dragging" ? { ...initialState, attempt: s.attempt } : s;

    case "DROP":
      // A drop is accepted when dragging, or from the file picker while closed.
      return s.phase === "dragging" || s.phase === "closed" ? startAttempt(s, e.file) : s;

    case "ABSORB_DONE":
      if (s.phase !== "absorbing") return s;
      // The reader may already have failed while the document was falling.
      if (s.extractionDone && s.error) return { ...s, phase: "error" };
      return settle({ ...s, phase: "stirring" });

    case "STIR_ELAPSED":
      return settle({ ...s, stirElapsed: true });

    case "EXTRACT_OK":
      if (e.attempt !== s.attempt || s.phase === "form" || s.phase === "closed") return s;
      return settle({ ...s, fields: e.fields, source: e.source, extractionDone: true, error: null });

    case "EXTRACT_FAIL":
      if (e.attempt !== s.attempt || s.phase === "form" || s.phase === "closed") return s;
      // Skipping past a failure lands on an empty form, never a half-filled one.
      return settle({ ...s, error: e.error, fields: null, extractionDone: true });

    case "EMIT_DONE":
      return s.phase === "emitting" ? { ...s, phase: "form" } : s;

    case "SKIP":
      if (s.phase === "absorbing" || s.phase === "stirring" || s.phase === "emitting") {
        return { ...s, phase: "form", fields: s.error ? null : s.fields };
      }
      return s;

    case "MANUAL":
      return s.phase === "error" ? { ...s, phase: "form", fields: null } : s;

    case "RETRY":
      return s.phase === "error" ? startAttempt(s, s.file) : s;
  }
}
