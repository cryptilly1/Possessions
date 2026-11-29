import { describe, expect, it } from "vitest";
import { resolveMode } from "@/lib/mode";

describe("resolveMode", () => {
  it.each([
    ["local", "local"],
    ["LOCAL", "local"],
    [" local ", "local"],
    ["judge", "judge"],
    ["", "judge"],
    [undefined, "judge"],
    ["production", "judge"],
  ])("resolves %j to %s", (raw, expected) => {
    expect(resolveMode(raw as string | undefined)).toBe(expected);
  });
});
