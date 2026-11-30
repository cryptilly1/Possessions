# Possession as an MCP server

Possession ships an [MCP](https://modelcontextprotocol.io) server. It lets an agent such as Kiro **investigate a House**: ask what is draining it, what is safe to exorcise, which warranties are weakening, which items are cursed.

> Read-only by design. The server can look. It cannot add, change, approve or execute anything.

## Why

The House is more useful when an agent can reason over it, not only when you click through it. With the server connected, Kiro can answer "which subscription should I cancel first, and why?" with the engine's own verdict and numbers, and then point you to the Rites board, where **you** do the cancelling.

The numbers match the app exactly, because the server calls the same tool layer the Confessor uses (`lib/confessor/toolkit.ts`), which calls the same deterministic engine.

## Use it

1. In the app, open **Sanctum > Security and privacy > Export**. Save the JSON file somewhere private. It contains your personal data, and `possession-*.json` is gitignored so it cannot be committed by accident.
2. Add the server to Kiro's MCP config (`.kiro/settings/mcp.json` in the workspace, or `~/.kiro/settings/mcp.json`):

```json
{
  "mcpServers": {
    "possession": {
      "command": "node",
      "args": [
        "/ABSOLUTE/PATH/TO/possession/node_modules/tsx/dist/cli.mjs",
        "/ABSOLUTE/PATH/TO/possession/mcp/server.ts",
        "/ABSOLUTE/PATH/TO/possession-export.json"
      ],
      "disabled": false
    }
  }
}
```

Absolute paths avoid depending on the directory Kiro starts the server from. To try it from a terminal: `npm run mcp -- path/to/export.json`.

3. Re-export whenever you want the agent to see newer data. The server notices the file changed and reloads it, with no restart.

## Tools

| Tool | Answers |
|---|---|
| `house_summary` | vitality and why, monthly drain, the most urgent alerts |
| `monthly_drain` | what each feeder costs per month, and the total |
| `exorcise_candidates` | feeders worth cancelling, each with a verdict, the reason, savings and a cancel-before date |
| `upcoming_rituals` | renewals and expiries due within N days |
| `weakening_wards` | warranties and coverage that are ending or broken |
| `curses` | active safety recalls with hazard and remedy |
| `find_possession` | one possession's full status by name |
| `cancel_guide` | how to cancel with a vendor, from the open Grimoire: cancel page, steps, difficulty 1 to 5, tricks on the public record, and whether it lives in this House |

All are annotated `readOnlyHint: true`.

## What it deliberately does not do

- **No write tools.** `propose_possession`, `propose_ritual` and `navigate` exist for the in-app Confessor, where a human sees a card and clicks Confirm. They are excluded here. The human-gate rule (agents propose and prepare, only a human completes a high-risk rite) holds across MCP too.
- **No accounts or keys.** It reads a file you exported. It never touches Supabase, your session or any secret.
- **No bypassing your privacy settings.** If you switched a category off in Sanctum, those tools return `blocked` with an explanation, never data. If you switched the Confessor off, every tool is blocked.

## Tests

`tests/unit/mcp.test.ts` starts the real server over stdio and connects a real MCP client. It checks that only the read-only tools are listed, results match the in-process tools exactly, bad input is a tool error rather than a crash, write or approve calls are refused, privacy settings are honoured, a changed export is picked up live, a broken file is survivable, and stdout stays clean for the protocol.
