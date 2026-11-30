// Copies the Grimoire into the extension, which cannot read files from the app.
// A unit test fails if the copy drifts, so run `npm run grimoire:sync` after editing grimoire/atlas.json.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const atlas = JSON.parse(readFileSync(path.join(root, "grimoire/atlas.json"), "utf8"));
const out = { version: atlas.version, updated: atlas.updated, vendors: atlas.vendors };
writeFileSync(path.join(root, "extension/grimoire.json"), JSON.stringify(out, null, 2) + "\n");
console.log(`extension/grimoire.json: ${out.vendors.length} vendors`);
