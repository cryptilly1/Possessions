// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const apply = vi.fn();
const house = { snapshot: { possessions: [] as unknown[], curses: [] as unknown[] }, apply };
vi.mock("@/lib/repo/house-provider", () => ({ useHouse: () => house }));
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { error: vi.fn() }) }));

import { useCurseScan } from "@/components/curses/curse-scanner";
import { useHaunt } from "@/lib/haunt/store";

const laptop = { id: "ward_1", kind: "ward", name: "Toshiba laptop", brand: "Toshiba", model: "Satellite" };
const curse = { id: "curse_26-1_ward_1", possessionId: "ward_1", recallNumber: "26-1", title: "Laptops recalled", hazard: "Fire", status: "active", matchedAt: "2026-12-01T00:00:00.000Z" };

let held: { id: string }[];
const jumpscare = vi.fn();

beforeEach(() => {
  sessionStorage.clear();
  held = [];
  house.snapshot = { possessions: [laptop], curses: [] };
  apply.mockReset().mockImplementation(async (op: { curses: { id: string }[] }) => {
    // Like the House: a curse it already holds is not added again.
    for (const c of op.curses) if (!held.some((h) => h.id === c.id)) held.push(c);
    return { ok: true, snapshot: { curses: [...held] }, events: [] };
  });
  jumpscare.mockReset().mockReturnValue(true);
  useHaunt.setState({ jumpscare });
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify({ curses: [curse], checked: 1, live: true }), { status: 200 })),
  );
});
afterEach(() => vi.unstubAllGlobals());

describe("the recall scan", () => {
  it("announces a new hex once, even when two scans are started together", async () => {
    const { result } = renderHook(() => useCurseScan());
    await act(async () => {
      await Promise.all([result.current.scan({ quiet: true }), result.current.scan({ quiet: true })]);
    });
    expect(held).toHaveLength(1);
    expect(jumpscare).toHaveBeenCalledTimes(1);
  });

  it("a later scan does not announce a hex the House already holds", async () => {
    const { result } = renderHook(() => useCurseScan());
    await act(async () => {
      await result.current.scan({ quiet: true });
    });
    await act(async () => {
      await result.current.scan({ quiet: true });
    });
    expect(jumpscare).toHaveBeenCalledTimes(1);
  });

  it("still records a hex when the scare is held back (cooldown, Calm, reduced motion)", async () => {
    jumpscare.mockReturnValue(false);
    const { result } = renderHook(() => useCurseScan());
    await act(async () => {
      await result.current.scan({ quiet: true });
    });
    expect(held).toHaveLength(1);
  });

  it("does not frighten for a recall that is the same notice as a hex the House already holds", async () => {
    // The House kept the hex it had, so the newly reported one is not new.
    apply.mockImplementation(async () => ({ ok: true, snapshot: { curses: [{ id: "curse_16131_ward_1" }] }, events: [] }));
    const { result } = renderHook(() => useCurseScan());
    await act(async () => {
      await result.current.scan({ quiet: true });
    });
    expect(jumpscare).not.toHaveBeenCalled();
  });

  it("reports in even when nothing is new, so duplicates the House holds get merged", async () => {
    house.snapshot = { possessions: [laptop], curses: [curse] };
    held = [curse];
    const { result } = renderHook(() => useCurseScan());
    await act(async () => {
      await result.current.scan({ quiet: true });
    });
    expect(apply).toHaveBeenCalledWith({ type: "curse.upsert", curses: [] });
    expect(jumpscare).not.toHaveBeenCalled();
  });
});
