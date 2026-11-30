import { mkdtempSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import type { HouseSnapshot } from "@/lib/domain/types";
import { TOOLS } from "@/lib/confessor/toolkit";
import { buildSeed } from "@/lib/seed";
import { callHouseTool, MCP_TOOL_NAMES } from "../../mcp/tools";
import { HouseFileError, readHouseFile } from "../../mcp/house-source";

const root = path.resolve(__dirname, "../..");
const tsxCli = path.join(root, "node_modules/tsx/dist/cli.mjs");
const serverTs = path.join(root, "mcp/server.ts");
const NOW = new Date();

let dir: string;
const write = (name: string, data: unknown) => {
  const f = path.join(dir, name);
  writeFileSync(f, typeof data === "string" ? data : JSON.stringify(data));
  return f;
};
const house = (edit?: (s: HouseSnapshot) => void) => {
  const s = buildSeed(NOW);
  edit?.(s);
  // The shape Sanctum's Export produces: the snapshot plus a note.
  return { exportedAt: NOW.toISOString(), note: "Original files are not included.", ...s };
};

beforeAll(() => {
  dir = mkdtempSync(path.join(tmpdir(), "possession-mcp-"));
});

const clients: Client[] = [];
async function connect(file: string) {
  const client = new Client({ name: "test", version: "0" });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [tsxCli, serverTs, file], stderr: "pipe" }));
  clients.push(client);
  return client;
}
afterEach(async () => {
  await Promise.all(clients.splice(0).map((c) => c.close().catch(() => {})));
});

const call = async (c: Client, name: string, args: Record<string, unknown> = {}) => {
  const r = (await c.callTool({ name, arguments: args })) as { content: { type: string; text: string }[]; isError?: boolean };
  return { text: r.content[0].text, json: JSON.parse(r.content[0].text.startsWith("{") ? r.content[0].text : "{}"), isError: !!r.isError };
};

describe("the MCP allowlist", () => {
  it("contains only read-only tools that exist in the toolkit", () => {
    for (const n of MCP_TOOL_NAMES) expect(Object.keys(TOOLS)).toContain(n);
    for (const forbidden of ["propose_possession", "propose_ritual", "navigate"]) expect(MCP_TOOL_NAMES as readonly string[]).not.toContain(forbidden);
  });

  it("never lets a write or approval tool in by name", () => {
    for (const n of MCP_TOOL_NAMES) expect(n).not.toMatch(/propose|create|update|delete|approve|execute|exorcise_now|save/);
  });
});

describe("tools over a real MCP connection", () => {
  it("lists exactly the read-only tools, each marked read-only", async () => {
    const c = await connect(write("a.json", house()));
    const { tools } = await c.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([...MCP_TOOL_NAMES].sort());
    for (const t of tools) {
      expect(t.annotations).toMatchObject({ readOnlyHint: true, destructiveHint: false });
      expect(t.description).toBeTruthy();
    }
  }, 30_000);

  it("explains how to use it, and who holds the final say", async () => {
    const c = await connect(write("i.json", house()));
    expect(c.getInstructions()).toMatch(/read-only/i);
    expect(c.getInstructions()).toMatch(/only the human/i);
  }, 30_000);

  it("answers with the engine's own numbers", async () => {
    const c = await connect(write("b.json", house()));
    const drain = await call(c, "monthly_drain");
    expect(drain.json.total).toBe("$50.96 / month");
    expect((drain.json.feeders as unknown[]).length).toBe(4);

    const ex = await call(c, "exorcise_candidates");
    expect((ex.json.items as { name: string; verdict: string }[])[0]).toMatchObject({ name: "Adobe Creative Cloud", verdict: "SAFE TO EXORCISE" });

    const wards = await call(c, "weakening_wards");
    expect(wards.text).toContain("Warranty expires in 18 days.");

    const curses = await call(c, "curses");
    expect(curses.text).toContain("burn and fire hazards");

    const found = await call(c, "find_possession", { query: "adobe" });
    expect(found.text).toContain("SAFE TO EXORCISE");
  }, 40_000);

  it("matches the in-process tool results exactly", async () => {
    const file = write("c.json", house());
    const c = await connect(file);
    const viaMcp = await call(c, "house_summary");
    const direct = JSON.parse(callHouseTool("house_summary", {}, readHouseFile(file), NOW).text);
    expect(viaMcp.json.monthlyDrain).toBe(direct.monthlyDrain);
    expect(viaMcp.json.vitality).toEqual(direct.vitality);
  }, 30_000);

  it("rejects bad input as a tool error, not a crash", async () => {
    const c = await connect(write("d.json", house()));
    await expect(c.callTool({ name: "upcoming_rituals", arguments: { days: 99999 } })).resolves.toMatchObject({ isError: true });
    await expect(c.callTool({ name: "find_possession", arguments: {} })).resolves.toMatchObject({ isError: true });
    expect((await call(c, "monthly_drain")).json.total).toBe("$50.96 / month"); // still alive
  }, 30_000);

  it("cannot be asked to write, approve or execute anything", async () => {
    const c = await connect(write("e.json", house()));
    for (const name of ["propose_possession", "approve_rite", "execute_exorcism", "navigate"]) {
      await expect(c.callTool({ name, arguments: {} })).resolves.toMatchObject({ isError: true });
    }
  }, 30_000);
});

describe("privacy follows the House's own settings", () => {
  it("returns 'blocked', not data, for categories switched off in Sanctum", async () => {
    const c = await connect(write("p.json", house((s) => (s.house.settings.aiPrivacy.categories = ["wards", "dungeon"]))));
    const drain = await call(c, "monthly_drain");
    expect(drain.json.blocked).toBe(true);
    expect(drain.text).not.toContain("Adobe");
    expect(drain.text).not.toContain("$50.96");
    expect((await call(c, "weakening_wards")).text).toContain("Warranty expires in 18 days.");
    expect((await call(c, "find_possession", { query: "netflix" })).json.matches).toEqual([]);
  }, 40_000);

  it("shuts everything when the Confessor is switched off", async () => {
    const c = await connect(write("q.json", house((s) => (s.house.settings.aiPrivacy.enabled = false))));
    for (const name of MCP_TOOL_NAMES) {
      const args = name === "find_possession" ? { query: "x" } : name === "cancel_guide" ? { vendor: "Netflix" } : {};
      expect((await call(c, name, args)).json.blocked, name).toBe(true);
    }
  }, 40_000);
});

describe("the export file", () => {
  it("picks up a fresh export without restarting", async () => {
    const file = write("live.json", house());
    const c = await connect(file);
    expect((await call(c, "monthly_drain")).json.total).toBe("$50.96 / month");
    writeFileSync(file, JSON.stringify(house((s) => (s.possessions = s.possessions.filter((p) => p.id !== "feeder_adobe")))));
    const later = new Date(Date.now() + 5000);
    utimesSync(file, later, later); // make the change visible even on coarse file systems
    expect((await call(c, "monthly_drain")).json.total).toBe("$30.97 / month");
  }, 40_000);

  it("survives the file being replaced by something broken", async () => {
    const file = write("flaky.json", house());
    const c = await connect(file);
    writeFileSync(file, "{ oops");
    const later = new Date(Date.now() + 5000);
    utimesSync(file, later, later);
    const r = await call(c, "monthly_drain");
    expect(r.isError).toBe(true);
    expect(r.text).toMatch(/not valid JSON/);
  }, 30_000);

  it("explains unreadable files in plain words", () => {
    expect(() => readHouseFile(path.join(dir, "missing.json"))).toThrow(HouseFileError);
    expect(() => readHouseFile(write("junk.json", "nope"))).toThrow(/not valid JSON/);
    expect(() => readHouseFile(write("wrong.json", { hello: "world" }))).toThrow(/does not look like a Possession export/);
  });
});

describe("starting the server", () => {
  it("exits with a readable message when the file is wrong", async () => {
    const { spawnSync } = await import("node:child_process");
    const r = spawnSync(process.execPath, [tsxCli, serverTs, path.join(dir, "missing.json")], { encoding: "utf8" });
    expect(r.status).toBe(1);
    expect(r.stderr).toMatch(/Cannot read/);
    expect(r.stdout).toBe(""); // stdout is the protocol channel and must stay clean
  }, 30_000);
});
