// Packs the browser extension into dist/possession-extension.zip, ready to load or to upload to a store.
// The Grimoire copy is refreshed first, so the zip never ships a stale atlas.
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
execFileSync(process.execPath, [path.join(root, "scripts/sync-grimoire.mjs")], { stdio: "inherit" });
const { version } = JSON.parse(readFileSync(path.join(root, "extension/manifest.json"), "utf8"));
const out = path.join(root, "dist", "possession-extension.zip");
mkdirSync(path.dirname(out), { recursive: true });
rmSync(out, { force: true });
// README stays in the repo; everything Chrome needs goes in the zip.
execFileSync("zip", ["-r", "-q", "-X", out, ".", "-x", "README.md", "-x", "*.DS_Store"], { cwd: path.join(root, "extension"), stdio: "inherit" });
// The deployed House offers the same zip for download from its Extension page.
copyFileSync(out, path.join(root, "public", "possession-extension.zip"));
console.log(`dist/possession-extension.zip and public/possession-extension.zip (version ${version})`);
