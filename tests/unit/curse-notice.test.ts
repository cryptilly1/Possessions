import { describe, expect, it } from "vitest";
import { cpscRecallSchema, matchRecalls, type CpscRecall } from "@/lib/curses/cpsc";
import { noticeKey, productKey, sameNotice, tidyCurses } from "@/lib/curses/notice";
import { applyOp, type OpContext } from "@/lib/domain/ops";
import type { Curse } from "@/lib/domain/types";
import { buildSeed } from "@/lib/seed";

const NOW = new Date("2026-12-04T12:00:00.000Z");
let n = 0;
const ctx: OpContext = { now: NOW, newId: (p) => `${p}_${++n}` };

// Real titles from the CPSC feed for Toshiba: a recall, then its expansion, then two different notices.
const recall = (id: number, number: string, date: string, title: string, text = "Satellite laptops"): CpscRecall =>
  cpscRecallSchema.parse({ RecallID: id, RecallNumber: number, RecallDate: date, Title: title, Description: text, Products: [{ Name: "Toshiba laptop" }] });

const ORIGINAL = recall(6688, "16131", "2016-03-30", "Toshiba Recalls Laptop Computer Battery Packs Due to Burn and Fire Hazards");
const EXPANDED = recall(7946, "17064", "2017-01-04", "Toshiba Expands Recall of Laptop Computer Battery Packs Due to Burn and Fire Hazards");
const T_SERIES = recall(324, "10330", "2010-09-02", "Toshiba Recalls T Series Notebook Computers Due to Burn Hazard");
const laptop = { id: "ward_new", name: "My Toshiba", brand: "Toshiba", model: "Satellite" };

describe("one notice, one hex", () => {
  it("reads a recall and its expansion as the same notice", () => {
    expect(noticeKey(ORIGINAL.Title)).toBe(noticeKey(EXPANDED.Title));
    expect(noticeKey(ORIGINAL.Title)).not.toBe(noticeKey(T_SERIES.Title));
  });

  it("gives a device one hex for a recall that was later expanded, the newest", () => {
    const hexes = matchRecalls([laptop], [ORIGINAL, EXPANDED], NOW);
    expect(hexes.map((h) => h.recallNumber)).toEqual(["17064"]);
  });

  it("keeps different notices on the same device apart", () => {
    const hexes = matchRecalls([laptop], [ORIGINAL, EXPANDED, T_SERIES], NOW);
    expect(hexes.map((h) => h.recallNumber).sort()).toEqual(["10330", "17064"]);
  });

  it("does not merge the same notice across two devices", () => {
    const other = { ...laptop, id: "ward_other", name: "Other Toshiba" };
    expect(matchRecalls([laptop, other], [ORIGINAL, EXPANDED], NOW)).toHaveLength(2);
  });
});

describe("tidying hexes already saved", () => {
  const rec = (over: Partial<Curse> & Pick<Curse, "id" | "recallNumber" | "title">): Curse => ({
    houseId: "h",
    possessionId: "ward_new",
    hazard: "Fire",
    matchedAt: NOW.toISOString(),
    status: "active",
    ...over,
  });
  const a = rec({ id: "curse_16131_ward_new", recallNumber: "16131", title: ORIGINAL.Title, recallDate: "2016-03-30T00:00:00.000Z" });
  const b = rec({ id: "curse_17064_ward_new", recallNumber: "17064", title: EXPANDED.Title, recallDate: "2017-01-04T00:00:00.000Z" });

  it("keeps the newest announcement of a duplicated notice", () => {
    expect(tidyCurses([a, b]).map((c) => c.id)).toEqual([b.id]);
    expect(tidyCurses([b, a]).map((c) => c.id)).toEqual([b.id]);
  });

  it("never undoes a choice: the one already resolved or dismissed stays", () => {
    const done = { ...a, status: "resolved" as const };
    expect(tidyCurses([b, done]).map((c) => c.id)).toEqual([done.id]);
  });

  it("leaves a single hex, and unrelated hexes, alone", () => {
    const other = rec({ id: "curse_10330_ward_new", recallNumber: "10330", title: T_SERIES.Title });
    expect(tidyCurses([a])).toEqual([a]);
    expect(tidyCurses([a, other])).toHaveLength(2);
  });

  it("the House merges duplicates it already holds the next time a scan reports in", () => {
    const seed = buildSeed(NOW);
    const withDupes = { ...seed, curses: [a, b, ...seed.curses] };
    const r = applyOp(withDupes, { type: "curse.upsert", curses: [] }, ctx);
    if (!r.ok) throw new Error(r.error);
    expect(r.snapshot.curses.filter((c) => c.possessionId === "ward_new").map((c) => c.id)).toEqual([b.id]);
    expect(r.snapshot.curses.some((c) => c.id === "curse_24122_ward_toshiba")).toBe(true); // the seeded hex is untouched
  });

  it("an expansion of a hex the House already holds is not added as a second one, and is not logged", () => {
    const seed = buildSeed(NOW);
    const held = { ...seed, curses: [a, ...seed.curses] };
    const { houseId: _h, ...incoming } = b; // eslint-disable-line @typescript-eslint/no-unused-vars
    const r = applyOp(held, { type: "curse.upsert", curses: [incoming] }, ctx);
    if (!r.ok) throw new Error(r.error);
    const mine = r.snapshot.curses.filter((c) => c.possessionId === "ward_new");
    expect(mine).toHaveLength(1);
    expect(mine[0].id).toBe(b.id); // the newest announcement
    expect(r.snapshot.activity.filter((x) => x.text.includes("hex was matched") && x.possessionId === "ward_new")).toHaveLength(1);
  });
});

describe("the Samsung Galaxy Note 7 notices, as CPSC publishes them", () => {
  const ORIGINAL_NOTE7 = recall(7856, "16266", "2016-09-15", "Samsung Recalls Galaxy Note7 Smartphones Due to Serious Fire and Burn Hazards", "Galaxy Note7 smartphones sold before September 15, 2016");
  const EXPANDED_NOTE7 = recall(
    7876,
    "17011",
    "2016-10-13",
    "Samsung Expands Recall of Galaxy Note7 Smartphones Based on Additional Incidents with Replacement Phones; Serious Fire and Burn Hazards",
    "Galaxy Note7 smartphones",
  );
  const phone = { id: "ward_note7", name: "My Galaxy Note 7", brand: "Samsung", model: "Galaxy Note 7" };

  it("the expansion of a Note 7 recall is one hex on the phone, the newest", () => {
    const hexes = matchRecalls([phone], [ORIGINAL_NOTE7, EXPANDED_NOTE7], NOW);
    expect(hexes.map((h) => h.recallNumber)).toEqual(["17011"]);
  });

  it("the same pair, arriving in either order, gives the same single hex", () => {
    expect(matchRecalls([phone], [EXPANDED_NOTE7, ORIGINAL_NOTE7], NOW).map((h) => h.recallNumber)).toEqual(["17011"]);
  });

  it("reads the product the same way whether the model is written Note7 or Note 7", () => {
    expect(productKey("Samsung Recalls Galaxy Note 7 Smartphones Due to Fire")).toBe(productKey(ORIGINAL_NOTE7.Title));
  });

  it("keeps two recalls of the same product apart when neither expands the other", () => {
    const a = recall(1, "100", "2016-01-01", "Samsung Recalls Galaxy Note7 Smartphones Due to Fire Hazard");
    const b = recall(2, "101", "2016-02-01", "Samsung Recalls Galaxy Note7 Chargers Due to Shock Hazard");
    expect(matchRecalls([phone], [a, b], NOW)).toHaveLength(2);
  });

  it("the phone's own Note 7 notice is not merged with a notice about another product", () => {
    const tab = recall(3, "102", "2016-03-01", "Samsung Recalls Galaxy Tab Batteries Due to Fire Hazard", "Galaxy Note7 and Galaxy Tab tablets");
    expect(sameNotice({ title: ORIGINAL_NOTE7.Title }, { title: tab.Title })).toBe(false);
  });
});
