import { describe, expect, it } from "vitest";
import { conversationTurn, parseWake, stripWake } from "@/lib/voice/listen";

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

describe("talking to the open mirror", () => {
  it("takes any real question, with or without the wake words", () => {
    expect(conversationTurn("What can I exorcise?")).toEqual({ kind: "ask", text: "What can I exorcise?" });
    expect(conversationTurn("  how do I cancel   Spotify ")).toEqual({ kind: "ask", text: "how do I cancel Spotify" });
    expect(conversationTurn("Mirror, mirror, which wards are weakening?")).toEqual({ kind: "ask", text: "which wards are weakening?" });
    expect(conversationTurn("Summary?")).toEqual({ kind: "ask", text: "Summary?" });
  });

  it("drops room noise that the transcriber turns into stock words", () => {
    for (const noise of ["Thank you.", "Thanks for watching!", "you", "Okay.", "Hmm", "...", "", "Netflix"]) {
      expect(conversationTurn(noise), noise).toEqual({ kind: "ignore" });
    }
  });

  it("ends the conversation, or stops listening, when told to", () => {
    expect(conversationTurn("That's all.")).toEqual({ kind: "farewell" });
    expect(conversationTurn("Goodbye mirror")).toEqual({ kind: "farewell" });
    expect(conversationTurn("Never mind")).toEqual({ kind: "farewell" });
    expect(conversationTurn("Stop listening")).toEqual({ kind: "stop" });
    // A question that merely contains those words is still a question.
    expect(conversationTurn("What happens if I stop paying for Netflix?")).toMatchObject({ kind: "ask" });
  });
});
