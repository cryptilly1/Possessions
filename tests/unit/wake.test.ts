import { describe, expect, it } from "vitest";
import { parseWake, stripWake } from "@/lib/voice/listen";

describe("the mirror's wake phrase", () => {
  it("wakes on 'mirror mirror' and 'mirror mirror on the wall', and keeps the question", () => {
    expect(parseWake("Mirror, mirror, what's draining the house?")).toBe("what's draining the house?");
    expect(parseWake("Mirror mirror on the wall, what's feeding large?")).toBe("what's feeding large?");
    expect(parseWake("mirror mirror")).toBe("");
    expect(parseWake("Mirror, mirror on the wall.")).toBe("");
  });

  it("tolerates a clipped first word from the transcriber", () => {
    expect(parseWake("Er, mirror mirror, any recalls?")).toBe("any recalls?");
    expect(parseWake("Mira mirror, what can I exorcise?")).toBe("what can I exorcise?");
  });

  it("does not wake on ordinary speech that happens to say mirror once", () => {
    expect(parseWake("I bought a new mirror for the hall")).toBeNull();
    expect(parseWake("what's draining the house")).toBeNull();
  });

  it("strips the wake phrase from a typed or dictated question", () => {
    expect(stripWake("Mirror mirror, what's due this week?")).toBe("what's due this week?");
    expect(stripWake("What's due this week?")).toBe("What's due this week?");
  });
});
