import type { z } from "zod";
import type { HouseSnapshot } from "@/lib/domain/types";
import { runTool, TOOLS, type ToolName } from "@/lib/confessor/toolkit";

/**
 * The tools an outside agent may use. Deliberately a short allowlist of READ-ONLY tools.
 *
 * Left out on purpose:
 *   propose_possession, propose_ritual  they exist to hand a proposal to a human in the app's UI
 *   navigate                            it opens a page in the app, which an MCP client cannot do
 *
 * There is no tool that writes, approves or executes anything. An agent can investigate the House,
 * but the human gates (approve and execute a rite) stay inside the app, where a person clicks.
 */
export const MCP_TOOL_NAMES = [
  "house_summary",
  "monthly_drain",
  "exorcise_candidates",
  "upcoming_rituals",
  "weakening_wards",
  "curses",
  "find_possession",
  "cancel_guide",
] as const satisfies readonly ToolName[];

export type McpToolName = (typeof MCP_TOOL_NAMES)[number];

export interface McpToolResult {
  text: string;
  isError: boolean;
}

/** Zod raw shape for the SDK's registerTool. */
export const inputShape = (name: McpToolName): z.ZodRawShape => (TOOLS[name].inputSchema as unknown as z.ZodObject).shape;

export const describeTool = (name: McpToolName) => TOOLS[name].description;

/**
 * Run one tool against a House. Privacy settings are honoured exactly as in the Confessor: a hidden
 * category comes back as "blocked" with an explanation, never as data.
 */
export function callHouseTool(name: McpToolName, input: unknown, snapshot: HouseSnapshot, now = new Date()): McpToolResult {
  const result = runTool(name, input, { snapshot, now }) as Record<string, unknown>;
  const isError = typeof result?.error === "string";
  return { text: JSON.stringify(result, null, 2), isError };
}
