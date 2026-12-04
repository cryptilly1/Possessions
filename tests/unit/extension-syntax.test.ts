import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { describe, expect, it } from "vitest";

/**
 * Every script Chrome loads from the extension folder must at least parse. A single stray line in popup.js
 * once left the whole popup dead (it neither connected nor haunted), and nothing else noticed. Compiling
 * without running is enough to catch that, and it works for the service worker and content scripts too.
 */
const dir = path.resolve(import.meta.dirname, "../../extension");
const scripts = readdirSync(dir).filter((f) => f.endsWith(".js"));

describe("extension scripts", () => {
  it("finds the scripts it is meant to check", () => {
    expect(scripts).toEqual(expect.arrayContaining(["popup.js", "background.js", "bridge.js", "detect.js"]));
  });

  for (const file of scripts) {
    it(`${file} parses`, () => {
      const source = readFileSync(path.join(dir, file), "utf8");
      expect(() => new vm.Script(source, { filename: file })).not.toThrow();
    });
  }
});
