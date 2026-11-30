import { describe, expect, it } from "vitest";
import atlas from "@/grimoire/atlas.json";
import schema from "@/grimoire/atlas.schema.json";
import { cannedReply, cancelTarget, matchIntent } from "@/lib/confessor/canned";
import { runTool } from "@/lib/confessor/toolkit";
import { darkPatternKind, GRIMOIRE, grimoireFor, grimoireSchema, searchGrimoire } from "@/lib/grimoire";
import { buildSeed } from "@/lib/seed";

const NOW = new Date("2026-11-29T12:00:00.000Z");
const ctx = () => ({ snapshot: buildSeed(NOW), now: NOW });

describe("the Grimoire atlas", () => {
  it("validates, with unique ids", () => {
    expect(() => grimoireSchema.parse(atlas)).not.toThrow();
    expect(GRIMOIRE.length).toBeGreaterThanOrEqual(25);
  });

  it("never names a trick on a real vendor without a public record", () => {
    for (const e of GRIMOIRE.filter((x) => !x.sample && x.darkPatterns.length)) {
      expect(e.sources?.length, e.id).toBeGreaterThan(0);
      expect(e.notes, e.id).toBeTruthy();
    }
    const bad = structuredClone(atlas);
    bad.vendors.push({ id: "acme", name: "Acme", cancelUrl: "https://acme.example", steps: ["x"], difficulty: 5, darkPatterns: ["roach_motel"] } as never);
    expect(grimoireSchema.safeParse(bad).success).toBe(false);
  });

  it("only sends people to https pages, or to the sample store on this app", () => {
    for (const e of GRIMOIRE) expect(e.cancelUrl.startsWith("https://") || (e.sample && e.cancelUrl.startsWith("/")), e.id).toBe(true);
    const bad = structuredClone(atlas);
    bad.vendors[1].cancelUrl = "http://account.adobe.com/plans";
    expect(grimoireSchema.safeParse(bad).success).toBe(false);
  });

  it("matches its JSON Schema for contributors", () => {
    const vendor = schema.$defs.vendor;
    expect(vendor.properties.darkPatterns.items.enum).toEqual(darkPatternKind.options);
    expect(vendor.required).toEqual(["id", "name", "cancelUrl", "steps", "difficulty", "darkPatterns"]);
    expect(atlas.$schema).toBe("./atlas.schema.json");
  });

  it("finds vendors by name, alias, domain, or inside a sentence", () => {
    expect(grimoireFor("HBO Max")?.id).toBe("max");
    expect(searchGrimoire("netflix.com")[0].id).toBe("netflix");
    expect(searchGrimoire("spot")[0].id).toBe("spotify-premium");
    expect(searchGrimoire("my spotify account")[0].id).toBe("spotify-premium");
    expect(searchGrimoire("zzzz")).toEqual([]);
    expect(searchGrimoire("")).toHaveLength(GRIMOIRE.length);
  });
});

describe("cancel_guide, for the Confessor and the MCP server", () => {
  it("gives the steps, difficulty and sourced tricks, and says when you own it", () => {
    const r = runTool("cancel_guide", { vendor: "Adobe" }, ctx()) as Record<string, unknown>;
    expect(r).toMatchObject({ found: true, vendor: "Adobe Creative Cloud", difficulty: "4 of 5 (hard)", cancelPage: "https://account.adobe.com/plans", inYourHouse: "Adobe Creative Cloud" });
    expect(r.knownTricks).toEqual(["Retention bait", "Roach motel"]);
    expect((r.sources as string[])[0]).toMatch(/^https:\/\/www\.ftc\.gov\//);
  });

  it("says plainly when the Grimoire does not know a vendor", () => {
    expect(runTool("cancel_guide", { vendor: "Nobody Inc" }, ctx())).toMatchObject({ found: false });
  });

  it("is closed when feeders are hidden from the AI", () => {
    const c = ctx();
    c.snapshot.house.settings.aiPrivacy.categories = ["wards"];
    expect(runTool("cancel_guide", { vendor: "Netflix" }, c)).toMatchObject({ blocked: true });
  });

  it("answers 'how do I cancel X' without a model", () => {
    expect(cancelTarget("How do I cancel my Spotify subscription?")).toBe("Spotify");
    expect(cancelTarget("how can I get out of Amazon Prime")).toBe("Amazon Prime");
    expect(cancelTarget("cancel Adobe")).toBeNull();
    expect(matchIntent("How do I cancel Netflix?")).toBe("cancel_guide");
    expect(matchIntent("What can I cancel?")).toBe("exorcise"); // still the House's own question

    const r = cannedReply("How do I cancel Amazon Prime?", buildSeed(NOW), NOW);
    expect(r.text).toContain("Leaving Amazon Prime: 4 of 5 (hard).");
    expect(r.text).toContain("1. Sign in and open Memberships and Subscriptions");
    expect(r.text).toContain("On the public record: Roach motel.");
    expect(r.navigate?.[0]).toMatchObject({ href: "/grimoire?q=Amazon%20Prime" });

    expect(cannedReply("How do I cancel Adobe?", buildSeed(NOW), NOW).text).toContain("lives in your House. The Exorcist can walk this for you");
  });
});
