import { describe, expect, it } from "vitest";
import { authDecision } from "@/lib/auth/guard";
import type { Feeder } from "@/lib/domain/types";
import { decodeCertificate, deathCertificate, encodeCertificate } from "@/lib/engine/certificate";
import { buildSeed } from "@/lib/seed";

const NOW = new Date("2026-11-29T12:00:00.000Z");
const dropbox = () => buildSeed(NOW).possessions.find((p) => p.id === "feeder_dropbox") as Feeder;

describe("death certificates", () => {
  it("are issued only for the dead, with what is printed on them", () => {
    const c = deathCertificate(dropbox())!;
    expect(c).toMatchObject({ v: 1, name: "Dropbox Plus", kind: "Cloud storage subscription", months: 25, saved: "$143.88", cause: "Starvation. Unused for 13 months." });
    expect(c.number).toMatch(/^PSN-[A-Z0-9]{6}$/);
    expect(deathCertificate(dropbox())!.number).toBe(c.number); // the same death, the same number
    const alive = buildSeed(NOW).possessions.find((p) => p.id === "feeder_netflix") as Feeder;
    expect(deathCertificate(alive)).toBeNull();
  });

  it("name the cause as greed when the price grew and it was still in use", () => {
    const f = { ...(buildSeed(NOW).possessions.find((p) => p.id === "feeder_netflix") as Feeder), status: "defeated" as const, defeatedAt: NOW.toISOString(), recoveredMinor: 15588 };
    expect(deathCertificate(f)!.cause).toBe("Greed. It grew from $10.99 to $12.99.");
  });

  it("remember the tricks the Exorcist named, in the epitaph too", () => {
    const c = deathCertificate({ ...dropbox(), exitTricks: ["Confirmshaming", "Roach motel"] })!;
    expect(c.tricks).toEqual(["Confirmshaming", "Roach motel"]);
    expect(c.epitaph).toBe("It tried 2 tricks on the way out. None worked.");
  });

  it("travel inside a link and come back intact, including non-English names", () => {
    const c = { ...deathCertificate(dropbox())!, name: "Ciné+ Été 🎬" };
    const d = encodeCertificate(c);
    expect(d).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(decodeCertificate(d)).toEqual(c);
  });

  it("refuse links that are cut short, tampered with, or too long", () => {
    const d = encodeCertificate(deathCertificate(dropbox())!);
    expect(decodeCertificate(d.slice(0, 20))).toBeNull();
    expect(decodeCertificate("not-a-certificate")).toBeNull();
    expect(decodeCertificate(null)).toBeNull();
    expect(decodeCertificate("A".repeat(5000))).toBeNull();
    const forged = Buffer.from(JSON.stringify({ ...deathCertificate(dropbox())!, number: "<script>" })).toString("base64url");
    expect(decodeCertificate(forged)).toBeNull();
  });

  it("can be opened by anyone in local mode, without signing in", () => {
    expect(authDecision({ mode: "local", path: "/certificate", hasUser: false })).toBe("continue");
    expect(authDecision({ mode: "local", path: "/certificates-of-mine", hasUser: false })).toBe("to-login");
    expect(authDecision({ mode: "local", path: "/certificate", hasUser: false, defaultDemo: true })).toBe("continue"); // no demo House forced on a friend
  });
});
