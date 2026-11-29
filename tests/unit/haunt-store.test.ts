import { beforeEach, describe, expect, it } from "vitest";
import { hauntEnabled, makeBurst, resetHauntForTests, useHaunt } from "@/lib/haunt/store";

describe("bat bursts", () => {
  it("flies more bats at Terrifying than at Haunted", () => {
    expect(makeBurst("dungeon", "terrifying").length).toBeGreaterThan(makeBurst("dungeon", "haunted").length);
  });

  it("sends fly-out bats off the screen: every flight vector is long enough to leave it", () => {
    for (let i = 0; i < 30; i++) {
      for (const b of makeBurst("scare", "haunted")) {
        expect(b.kind).toBe("fly");
        expect(Math.hypot(b.dx, b.dy)).toBeGreaterThan(45);
        expect(b.scale).toBeGreaterThan(4);
      }
    }
  });

  it("gives crossing bats unique ids and a shared direction", () => {
    const flock = makeBurst("cross", "haunted");
    expect(new Set(flock.map((b) => b.id)).size).toBe(flock.length);
    expect(new Set(flock.map((b) => b.flip)).size).toBe(1);
  });
});

describe("haunt gating", () => {
  beforeEach(() => resetHauntForTests());

  it("is off before the store is ready, when reduced motion is on, when automated, and at Calm", () => {
    const base = { ready: true, level: "haunted" as const, reduced: false, automated: false };
    expect(hauntEnabled(base)).toBe(true);
    expect(hauntEnabled({ ...base, ready: false })).toBe(false);
    expect(hauntEnabled({ ...base, reduced: true })).toBe(false);
    expect(hauntEnabled({ ...base, automated: true })).toBe(false);
    expect(hauntEnabled({ ...base, level: "calm" })).toBe(false);
  });

  it("does not burst when disabled, and bursts when forced unless reduced motion or Calm", () => {
    useHaunt.setState({ ready: true, automated: true });
    useHaunt.getState().burst("scare");
    expect(useHaunt.getState().bats).toHaveLength(0);
    useHaunt.getState().burst("scare", { force: true });
    expect(useHaunt.getState().bats.length).toBeGreaterThan(0);

    useHaunt.setState({ bats: [], reduced: true });
    useHaunt.getState().burst("scare", { force: true });
    expect(useHaunt.getState().bats).toHaveLength(0);

    useHaunt.setState({ reduced: false, level: "calm" });
    useHaunt.getState().burst("scare", { force: true });
    expect(useHaunt.getState().bats).toHaveLength(0);
  });

  it("only leaves the approach once", () => {
    useHaunt.setState({ ready: true, approach: "walking" });
    useHaunt.getState().leaveApproach(true);
    expect(useHaunt.getState().approach).toBe("leaving");
    useHaunt.getState().leaveApproach(false);
    expect(useHaunt.getState().bats).toHaveLength(0);
  });
});

describe("jumpscares", () => {
  beforeEach(() => resetHauntForTests());
  const scare = { reason: "test" as const, title: "t", body: "b" };

  it("respects automation and the cooldown unless forced, and never runs at Calm or with reduced motion", () => {
    useHaunt.setState({ ready: true, automated: true });
    expect(useHaunt.getState().jumpscare(scare)).toBe(false);
    expect(useHaunt.getState().jumpscare(scare, { force: true })).toBe(true);
    useHaunt.getState().endScare();
    useHaunt.setState({ automated: false });
    expect(useHaunt.getState().jumpscare(scare)).toBe(false); // cooldown
    useHaunt.setState({ lastScareAt: 0, level: "calm" });
    expect(useHaunt.getState().jumpscare(scare, { force: true })).toBe(false);
    useHaunt.setState({ level: "haunted", reduced: true });
    expect(useHaunt.getState().jumpscare(scare, { force: true })).toBe(false);
  });

  it("never stacks two scares", () => {
    useHaunt.setState({ ready: true });
    expect(useHaunt.getState().jumpscare(scare)).toBe(true);
    expect(useHaunt.getState().jumpscare(scare, { force: true })).toBe(false);
  });

  it("skipping works from the gate, entering does not burst bats by itself", () => {
    useHaunt.setState({ ready: true, approach: "gate" });
    useHaunt.getState().leaveApproach(false);
    expect(useHaunt.getState().approach).toBe("gate");
    useHaunt.getState().leaveApproach(true);
    expect(useHaunt.getState().approach).toBe("leaving");
  });
});
