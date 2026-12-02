#!/usr/bin/env -S npx tsx
/**
 * Possession as an MCP server.
 *
 *   npm run mcp -- path/to/possession-export.json
 *   (or set POSSESSION_HOUSE_FILE)
 *
 * Gives any MCP client, including Kiro, read-only tools over a House: what is draining it, what is
 * safe to exorcise, which wards are weakening, which items are cursed. Answers come from the same
 * deterministic engine as the app, so the numbers match exactly.
 *
 * stdout carries the protocol. Anything human-readable goes to stderr.
 */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { HouseFileError, makeHouseLoader } from "./house-source";
import { callHouseTool, describeTool, inputShape, MCP_TOOL_NAMES } from "./tools";

const file = process.argv[2] ?? process.env.POSSESSION_HOUSE_FILE;
if (!file) {
  console.error("Usage: npm run mcp -- <possession-export.json>\nExport the file from Sanctum > Security and privacy > Export.");
  process.exit(2);
}

const loadHouse = makeHouseLoader(file);

// Fail fast, with a readable message, rather than at the first tool call.
try {
  loadHouse();
} catch (e) {
  console.error(e instanceof HouseFileError ? e.message : `Could not open the House: ${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
}

const server = new McpServer(
  { name: "possession", version: "0.1.0" },
  {
    instructions:
      "Possession is an ownership-intelligence app. These tools investigate one person's House: subscriptions (feeders), warranties (wards), recalls (hexes; the tool is named curses), renewals (rituals). " +
      "They are read-only. Report verdicts and numbers exactly as returned; never recompute them. " +
      "Cancelling a subscription is a high-risk action that only the human can do, in the app's Rites board. You can explain the verdict and point the user there.",
  },
);

for (const name of MCP_TOOL_NAMES) {
  server.registerTool(
    name,
    {
      title: `Possession: ${name.replace(/_/g, " ")}`,
      description: describeTool(name),
      inputSchema: inputShape(name),
      annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async (args: unknown) => {
      try {
        const r = callHouseTool(name, args, loadHouse());
        return { content: [{ type: "text" as const, text: r.text }], isError: r.isError };
      } catch (e) {
        // The export file was replaced with something unreadable between calls.
        return { content: [{ type: "text" as const, text: e instanceof HouseFileError ? e.message : "That lookup failed." }], isError: true };
      }
    },
  );
}

async function main() {
  await server.connect(new StdioServerTransport());
  console.error(`Possession MCP server ready. ${MCP_TOOL_NAMES.length} read-only tools. House file: ${file}`);
}

main().catch((e) => {
  console.error("The MCP server stopped:", e instanceof Error ? e.message : e);
  process.exit(1);
});
