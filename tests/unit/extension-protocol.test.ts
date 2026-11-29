import { describe, expect, it } from "vitest";
import { parseExtensionMessage, toHauntInputs } from "@/lib/extension/protocol";

const good = { id: "ext_hulu_1", vendor: "Hulu", origin: "https://www.hulu.com", amountMinor: 1799, currency: "USD", cycle: "monthly" as const };
const msg = (haunts: unknown[]) => ({ type: "possession:haunts", version: 1, haunts });

describe("hello", () => {
  it("accepts the extension introducing itself", () => {
    expect(parseExtensionMessage({ type: "possession:extension", version: 1, extensionVersion: "0.1.0" })).toEqual({ kind: "hello", extensionVersion: "0.1.0" });
  });
  it("rejects a wrong version, missing fields and junk", () => {
    expect(parseExtensionMessage({ type: "possession:extension", version: 2, extensionVersion: "0.1.0" })).toBeNull();
    expect(parseExtensionMessage({ type: "possession:extension", version: 1 })).toBeNull();
    for (const junk of [null, undefined, 5, "hi", [], {}, { type: "other" }]) expect(parseExtensionMessage(junk)).toBeNull();
  });
});

describe("haunts", () => {
  it("accepts well-formed candidates and reports every id it was sent", () => {
    const r = parseExtensionMessage(msg([good]));
    expect(r).toMatchObject({ kind: "haunts", candidates: [good], receivedIds: ["ext_hulu_1"] });
  });

  it("drops malformed candidates but still acknowledges them, so the extension forgets what we refused", () => {
    const r = parseExtensionMessage(msg([good, { id: "bad1", vendor: "X", origin: "javascript:alert(1)" }, { id: "bad2", vendor: "", origin: "https://a.com" }, { nope: true }]));
    expect(r).toMatchObject({ kind: "haunts" });
    if (r?.kind !== "haunts") throw new Error();
    expect(r.candidates.map((c) => c.id)).toEqual(["ext_hulu_1"]);
    expect(r.receivedIds).toEqual(["ext_hulu_1", "bad1", "bad2"]);
  });

  it.each([
    ["a path in the origin", "https://shop.example.com/checkout?token=secret"],
    ["a trailing slash", "https://shop.example.com/"],
    ["a script URL", "javascript:alert(1)"],
    ["a data URL", "data:text/html,<script>1</script>"],
    ["a file URL", "file:///etc/passwd"],
    ["credentials", "https://user:pw@shop.example.com"],
    ["not a URL", "shop.example.com"],
  ])("refuses %s", (_name, origin) => {
    const r = parseExtensionMessage(msg([{ ...good, origin }]));
    expect(r && r.kind === "haunts" && r.candidates).toEqual([]);
  });

  it("refuses absurd or invalid numbers, currencies and cycles", () => {
    for (const bad of [{ amountMinor: -5 }, { amountMinor: 0 }, { amountMinor: 1.5 }, { amountMinor: 1e12 }, { currency: "usd" }, { currency: "DOLLARS" }, { cycle: "fortnightly" }]) {
      const r = parseExtensionMessage(msg([{ ...good, ...bad }]));
      expect(r && r.kind === "haunts" && r.candidates, JSON.stringify(bad)).toEqual([]);
    }
  });

  it("cleans the vendor name and caps the batch", () => {
    const r = parseExtensionMessage(msg([{ ...good, vendor: "Hu\nlu\u0000" }]));
    expect(r && r.kind === "haunts" && r.candidates[0].vendor).toBe("Hu lu");
    expect(parseExtensionMessage(msg(Array.from({ length: 21 }, (_, i) => ({ ...good, id: `x${i}` }))))).toBeNull();
  });

  it("ignores extra fields instead of passing them along", () => {
    const r = parseExtensionMessage(msg([{ ...good, __proto__: { admin: true }, evil: "<script>", url: "https://shop.example.com/secret" }]));
    if (r?.kind !== "haunts") throw new Error();
    expect(r.candidates[0]).not.toHaveProperty("evil");
    expect(r.candidates[0]).not.toHaveProperty("url");
  });
});

describe("toHauntInputs", () => {
  it("makes review-only haunts: from the extension, never straight into the House", () => {
    const [h] = toHauntInputs([good], "USD");
    expect(h).toMatchObject({ source: "extension", vendor: "Hulu", amountMinor: 1799, cycle: "monthly", suggestedKind: "feeder", sourceRef: "https://www.hulu.com" });
  });
  it("falls back to the House currency", () => {
    expect(toHauntInputs([{ ...good, currency: undefined }], "NGN")[0].currency).toBe("NGN");
  });
});
