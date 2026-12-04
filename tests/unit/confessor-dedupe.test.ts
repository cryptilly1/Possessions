import { describe, expect, it } from "vitest";
import { answerText, collapseRepeat, RESEND_WINDOW_MS, shouldSend, uniqueParts } from "@/lib/confessor/dedupe";

const text = (t: string) => ({ type: "text", text: t });
const ANSWER = "Netflix costs you 15.49 a month and renews on the 3rd.";

describe("collapseRepeat", () => {
  it("collapses one answer said twice in a row", () => {
    expect(collapseRepeat(`${ANSWER} ${ANSWER}`)).toBe(ANSWER);
    expect(collapseRepeat(`${ANSWER}\n\n${ANSWER}`)).toBe(ANSWER);
  });
  it("leaves ordinary text, and short text, alone", () => {
    expect(collapseRepeat(ANSWER)).toBe(ANSWER);
    expect(collapseRepeat("No. No.")).toBe("No. No.");
    expect(collapseRepeat("Two different things. Then another thing entirely.")).toBe("Two different things. Then another thing entirely.");
  });
});

describe("uniqueParts", () => {
  it("drops an answer restated after a tool call", () => {
    const parts = [text(ANSWER), { type: "tool-curses", output: {} }, text(ANSWER)];
    expect(uniqueParts(parts).map((p) => p.type)).toEqual(["text", "tool-curses"]);
  });

  it("hides a repeat while it is still streaming in, and shows nothing twice when it finishes", () => {
    const early = [text(ANSWER), text("Netflix costs you 15.49 a mo")];
    expect(uniqueParts(early)).toHaveLength(1);
    expect(uniqueParts([text(ANSWER), text(ANSWER)])).toHaveLength(1);
  });

  it("keeps different text, and short repeats that may be deliberate", () => {
    expect(uniqueParts([text(ANSWER), text("Your warranty on the laptop ends in March.")])).toHaveLength(2);
    expect(uniqueParts([text("Yes."), text("Yes.")])).toHaveLength(2);
  });

  it("collapses a part that is itself one answer twice", () => {
    expect(uniqueParts([text(`${ANSWER} ${ANSWER}`)])[0].text).toBe(ANSWER);
  });

  it("shows the same proposal card once, whether it came as data or as tool output", () => {
    const proposal = { type: "proposal", name: "Kettle", amountMinor: 4000 };
    const parts = [
      { type: "data-proposal", data: proposal },
      { type: "tool-propose_possession", output: proposal },
      { type: "tool-propose_possession", output: { ...proposal } },
    ];
    expect(uniqueParts(parts)).toHaveLength(1);
    expect(uniqueParts([...parts, { type: "data-proposal", data: { ...proposal, name: "Toaster" } }])).toHaveLength(2);
  });

  it("shows the same navigate button once, from its input", () => {
    const nav = (page: string) => ({ type: "tool-navigate", input: { page } });
    expect(uniqueParts([nav("hexes"), nav("hexes")])).toHaveLength(1);
    expect(uniqueParts([nav("hexes"), nav("rituals")])).toHaveLength(2);
  });

  it("does not change the message it was given", () => {
    const parts = [text(`${ANSWER} ${ANSWER}`), text(ANSWER)];
    uniqueParts(parts);
    expect(parts[0].text).toBe(`${ANSWER} ${ANSWER}`);
    expect(parts).toHaveLength(2);
  });
});

describe("answerText", () => {
  it("reads the answer once", () => {
    expect(answerText([text(ANSWER), { type: "tool-curses", output: {} }, text(ANSWER)])).toBe(ANSWER);
  });
});

describe("shouldSend", () => {
  const none = { text: "", at: 0 };
  it("sends a question, and a different one straight after", () => {
    expect(shouldSend("ready", none, "what drains me", 1000)).toBe(true);
    expect(shouldSend("ready", { text: "what drains me", at: 1000 }, "and my warranties", 1100)).toBe(true);
  });
  it("does not send while an answer is still being written", () => {
    expect(shouldSend("submitted", none, "what drains me", 1000)).toBe(false);
    expect(shouldSend("streaming", none, "what drains me", 1000)).toBe(false);
  });
  it("does not send the same words twice in a moment, but does after the window", () => {
    const last = { text: "what drains me", at: 1000 };
    expect(shouldSend("ready", last, "what drains me", 1000 + 50)).toBe(false);
    expect(shouldSend("ready", last, "what drains me", 1000 + RESEND_WINDOW_MS + 1)).toBe(true);
  });
});
