import { beforeEach, describe, expect, it } from "vitest";
import { useUi } from "@/lib/ui-store";

describe("ui store", () => {
  beforeEach(() => {
    useUi.setState({ confessorOpen: false, summonOpen: false, searchOpen: false, inDungeon: false, confessorPrompt: null, summonPreset: null, pickNonce: 0, tourOpen: false });
  });

  it("closes the Confessor dock when the Dungeon opens", () => {
    useUi.getState().openConfessor();
    expect(useUi.getState().confessorOpen).toBe(true);
    useUi.getState().setInDungeon(true);
    expect(useUi.getState().confessorOpen).toBe(false);
  });

  it("does not close the embedded Confessor when already inside the Dungeon", () => {
    useUi.getState().setInDungeon(true);
    useUi.getState().openConfessor("Should I exorcise Adobe?");
    useUi.getState().setInDungeon(true);
    expect(useUi.getState().confessorOpen).toBe(true);
    expect(useUi.getState().confessorPrompt).toBe("Should I exorcise Adobe?");
  });

  it("toggles and clears prompts", () => {
    useUi.getState().toggleConfessor();
    expect(useUi.getState().confessorOpen).toBe(true);
    useUi.getState().toggleConfessor();
    expect(useUi.getState().confessorOpen).toBe(false);
  });

  it("opens Quick Summon with a preset", () => {
    useUi.getState().openSummon({ kind: "ward" });
    expect(useUi.getState()).toMatchObject({ summonOpen: true, summonPreset: { kind: "ward" } });
    useUi.getState().closeSummon();
    expect(useUi.getState().summonPreset).toBeNull();
  });
});
