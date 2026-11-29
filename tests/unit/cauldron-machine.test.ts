import { describe, expect, it } from "vitest";
import { cauldronReducer, gemCount, initialState, type CauldronEvent, type CauldronState } from "@/lib/cauldron/machine";

const file = { name: "adobe-receipt.pdf", size: 1000, type: "application/pdf" };
const fields = { vendor: "Adobe", amountMinor: 1999, currency: "USD", cycle: "monthly" as const, suggestedKind: "feeder" as const };

const run = (events: CauldronEvent[], from: CauldronState = initialState) => events.reduce(cauldronReducer, from);
const dropped = () => run([{ type: "DRAG_ENTER" }, { type: "DROP", file }]);

describe("cauldron machine: happy path", () => {
  it("walks drag, drop, absorb, stir, emit, form", () => {
    let s = run([{ type: "DRAG_ENTER" }]);
    expect(s.phase).toBe("dragging");
    s = cauldronReducer(s, { type: "DROP", file });
    expect(s).toMatchObject({ phase: "absorbing", attempt: 1, file });
    s = cauldronReducer(s, { type: "ABSORB_DONE" });
    expect(s.phase).toBe("stirring");
    s = cauldronReducer(s, { type: "EXTRACT_OK", attempt: 1, fields, source: "vision" });
    expect(s.phase).toBe("stirring"); // answer is in, but the pot has not stirred long enough
    s = cauldronReducer(s, { type: "STIR_ELAPSED" });
    expect(s.phase).toBe("emitting");
    s = cauldronReducer(s, { type: "EMIT_DONE" });
    expect(s).toMatchObject({ phase: "form", fields, source: "vision" });
  });

  it("never flashes past: a fast answer waits for the minimum stir", () => {
    let s = dropped();
    s = run([{ type: "EXTRACT_OK", attempt: 1, fields, source: "vision" }, { type: "ABSORB_DONE" }], s);
    expect(s.phase).toBe("stirring");
    expect(cauldronReducer(s, { type: "STIR_ELAPSED" }).phase).toBe("emitting");
  });

  it("keeps stirring while a slow answer is pending, even past the minimum", () => {
    let s = run([{ type: "ABSORB_DONE" }, { type: "STIR_ELAPSED" }], dropped());
    expect(s.phase).toBe("stirring");
    s = cauldronReducer(s, { type: "EXTRACT_OK", attempt: 1, fields, source: "vision" });
    expect(s.phase).toBe("emitting");
  });

  it("goes straight to the form when nothing was extracted", () => {
    const s = run([{ type: "ABSORB_DONE" }, { type: "STIR_ELAPSED" }, { type: "EXTRACT_OK", attempt: 1, fields: {}, source: "mock" }], dropped());
    expect(s.phase).toBe("form");
  });

  it("accepts a file from the picker without a drag", () => {
    expect(cauldronReducer(initialState, { type: "DROP", file }).phase).toBe("absorbing");
  });
});

describe("cauldron machine: failure", () => {
  it("belches smoke when the reader fails while stirring", () => {
    let s = run([{ type: "ABSORB_DONE" }, { type: "STIR_ELAPSED" }], dropped());
    s = cauldronReducer(s, { type: "EXTRACT_FAIL", attempt: 1, error: "Nothing readable." });
    expect(s).toMatchObject({ phase: "error", error: "Nothing readable.", fields: null });
  });

  it("holds the error until the minimum stir is done", () => {
    let s = run([{ type: "ABSORB_DONE" }, { type: "EXTRACT_FAIL", attempt: 1, error: "boom" }], dropped());
    expect(s.phase).toBe("stirring");
    s = cauldronReducer(s, { type: "STIR_ELAPSED" });
    expect(s.phase).toBe("error");
  });

  it("goes to error right after absorbing if the reader already failed", () => {
    const s = run([{ type: "EXTRACT_FAIL", attempt: 1, error: "boom" }, { type: "ABSORB_DONE" }], dropped());
    expect(s.phase).toBe("error");
  });

  it("offers a manual form and a retry", () => {
    const err = run([{ type: "ABSORB_DONE" }, { type: "STIR_ELAPSED" }, { type: "EXTRACT_FAIL", attempt: 1, error: "x" }], dropped());
    expect(cauldronReducer(err, { type: "MANUAL" })).toMatchObject({ phase: "form", fields: null });
    const retry = cauldronReducer(err, { type: "RETRY" });
    expect(retry).toMatchObject({ phase: "absorbing", attempt: 2, error: null, extractionDone: false, file });
  });

  it("ignores a late answer from an abandoned attempt", () => {
    let s = run([{ type: "ABSORB_DONE" }, { type: "STIR_ELAPSED" }, { type: "EXTRACT_FAIL", attempt: 1, error: "x" }, { type: "RETRY" }], dropped());
    s = cauldronReducer(s, { type: "EXTRACT_OK", attempt: 1, fields, source: "vision" }); // stale
    expect(s.fields).toBeNull();
    expect(s.extractionDone).toBe(false);
    s = cauldronReducer(s, { type: "EXTRACT_OK", attempt: 2, fields, source: "vision" });
    expect(s.fields).toEqual(fields);
  });
});

describe("cauldron machine: skip, close, drag", () => {
  it("skip jumps to the form from any animated phase, keeping fields only if the read succeeded", () => {
    const s = run([{ type: "ABSORB_DONE" }, { type: "EXTRACT_OK", attempt: 1, fields, source: "vision" }, { type: "SKIP" }], dropped());
    expect(s).toMatchObject({ phase: "form", fields });
    const failed = run([{ type: "ABSORB_DONE" }, { type: "EXTRACT_FAIL", attempt: 1, error: "x" }, { type: "SKIP" }], dropped());
    expect(failed).toMatchObject({ phase: "form", fields: null });
    expect(run([{ type: "SKIP" }]).phase).toBe("closed");
  });

  it("does not let a late answer overwrite a form the user is already editing", () => {
    let s = run([{ type: "SKIP" }], dropped());
    expect(s.phase).toBe("form");
    s = cauldronReducer(s, { type: "EXTRACT_OK", attempt: 1, fields, source: "vision" });
    expect(s.fields).toBeNull();
  });

  it("closes from anywhere and resets, keeping the attempt counter monotonic", () => {
    const s = cauldronReducer(dropped(), { type: "CLOSE" });
    expect(s).toMatchObject({ phase: "closed", file: null, fields: null, attempt: 1 });
    expect(cauldronReducer(s, { type: "DROP", file }).attempt).toBe(2);
  });

  it("leaving the window while dragging closes, but not once a file is dropped", () => {
    expect(run([{ type: "DRAG_ENTER" }, { type: "DRAG_LEAVE" }]).phase).toBe("closed");
    expect(cauldronReducer(dropped(), { type: "DRAG_LEAVE" }).phase).toBe("absorbing");
  });

  it("ignores a second drop while a document is already in the pot", () => {
    const s = dropped();
    expect(cauldronReducer(s, { type: "DROP", file: { ...file, name: "other.pdf" } })).toBe(s);
  });
});

describe("gemCount", () => {
  it("counts meaningful fields, not helper fields", () => {
    expect(gemCount(fields)).toBe(3); // vendor, amount, cycle
    expect(gemCount({})).toBe(0);
    expect(gemCount(null)).toBe(0);
  });
});
