import { readFileSync, statSync } from "node:fs";
import { houseSnapshotSchema, type HouseSnapshot } from "@/lib/domain/types";

/**
 * Where the MCP server gets its House: a Sanctum export file. No accounts, no database, no keys.
 * The file is re-read when it changes, so exporting again refreshes what the agent can see.
 */
export class HouseFileError extends Error {}

export function readHouseFile(file: string): HouseSnapshot {
  let raw: string;
  try {
    raw = readFileSync(file, "utf8");
  } catch {
    throw new HouseFileError(`Cannot read "${file}". Export your House from Sanctum > Security and privacy > Export, then pass that file.`);
  }
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    throw new HouseFileError(`"${file}" is not valid JSON. Use the file produced by Sanctum's Export.`);
  }
  const parsed = houseSnapshotSchema.safeParse(json);
  if (!parsed.success) {
    const where = parsed.error.issues[0]?.path.join(".") || "the file";
    throw new HouseFileError(`"${file}" does not look like a Possession export (problem at ${where}).`);
  }
  return parsed.data;
}

/** Cache by modification time so every tool call sees the latest export without re-parsing needlessly. */
export function makeHouseLoader(file: string) {
  let cached: { mtimeMs: number; snapshot: HouseSnapshot } | null = null;
  return (): HouseSnapshot => {
    const mtimeMs = (() => {
      try {
        return statSync(file).mtimeMs;
      } catch {
        return -1;
      }
    })();
    if (!cached || cached.mtimeMs !== mtimeMs) cached = { mtimeMs, snapshot: readHouseFile(file) };
    return cached.snapshot;
  };
}
