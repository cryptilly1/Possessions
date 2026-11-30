import { describe, expect, it } from "vitest";
import { followUps } from "@/lib/confessor/follow-ups";
import { buildSeed } from "@/lib/seed";

const now = new Date("2026-11-29T12:00:00Z");

describe("Confessor follow-up pills", () => {
  it("offers to exorcise the safe candidate and open the Feeding Room after 'what can I exorcise'", () => {
    const s = buildSeed(now);
    const pills = followUps({ tools: ["exorcise_candidates"], asked: "What can I exorcise?", snapshot: s, now });
    expect(pills.map((p) => p.label)).toContain("Exorcise Adobe Creative Cloud");
    expect(pills.some((p) => p.kind === "go" && p.href === "/dungeon?room=feeding")).toBe(true);
  });

  it("asks the user to answer for a feeder the House cannot judge, as real choices", () => {
    const s = buildSeed(now);
    const f = s.possessions.find((p) => p.kind === "feeder" && p.status === "active" && p.name !== "Adobe Creative Cloud")!;
    if (f.kind !== "feeder") throw new Error("seed");
    f.lastUsedAt = null;
    f.usageAttestedAt = undefined;
    f.usageChannels = ["desktop"];
    const pills = followUps({ tools: ["exorcise_candidates"], asked: "What can I exorcise?", snapshot: s, now });
    const answers = pills.filter((p) => p.kind === "answer");
    expect(answers.length).toBeGreaterThanOrEqual(2);
    for (const a of answers) if (a.kind === "answer") expect(a.op.type).toBe("usage.report");
  });

  it("never names anything in a category the Confessor may not read", () => {
    const s = buildSeed(now);
    s.house.settings.aiPrivacy.categories = ["wards", "dungeon"];
    const pills = followUps({ tools: ["exorcise_candidates", "monthly_drain"], asked: "What can I exorcise?", snapshot: s, now });
    expect(pills.map((p) => p.label).join(" ")).not.toMatch(/Adobe|Netflix|Spotify|Calm|Feeder/);
  });

  it("falls back to the suggested questions, without repeating the one just asked", () => {
    const s = buildSeed(now);
    const pills = followUps({ tools: [], asked: "House summary", snapshot: s, now });
    expect(pills.length).toBeGreaterThan(0);
    expect(pills.map((p) => p.label)).not.toContain("House summary");
  });
});
