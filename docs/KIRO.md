# How Possession was built with Kiro

This is an account of what Kiro's features actually did in this repository, including what they did not do. Everything listed here can be found under [`.kiro/`](../.kiro).

## Summary

| Kiro feature | In this repo | Honest status |
|---|---|---|
| **Steering** | 3 always-on documents | Used from the first commit. They shaped the code. |
| **Specs** | 11 specs (requirements, design, tasks) | Written from the built system, after the code. They document it. They did not drive it. |
| **Hooks** | 5 hooks, one with a tested script | Registered. The secret-blocking hook is real and tested. |
| **MCP** | Possession ships a read-only MCP server | Built and tested. Not used to build the app. |
| **Agent** | The whole build, in the IDE | Planned and implemented task by task with tests after each. |

## Steering: the rules that changed the code

[`.kiro/steering/`](../.kiro/steering) holds three short documents that were always in context.

- **`vocabulary-is-ia.md`** says every themed word must map to a real concept and that a scary headline always ships with a next action. This is why every page has a plain-language kicker ("Subscriptions and recurring payments" above "Feeders"), why the sidebar carries tooltips that say what each name means, and why a verdict always includes an action such as "Cancel before Dec 11, 2026 to avoid the next charge."
- **`human-gates-and-safety.md`** says high-risk rites need a human, the model never computes, and secrets never enter source. This became code: `canTransition` is the single gate for rites and it lives in the reducer, tool outputs are pre-formatted so the model cannot mangle a number, and `.env.local` is the only place a key lives.
- **`project-structure.md`** records the conventions that kept a large codebase consistent: one `HouseOp` reducer, a pure engine, dates as UTC calendar days, money as integer minor units.

## Specs: what each documents

[`.kiro/specs/`](../.kiro/specs) has `possession-house`, `dungeon-intel`, `exorcise-rites`, `confessor-agent`, `cauldron-evidence`, `seance-haunts`, `live-exorcist`, `pre-purchase-protection`, `grimoire`, `claims` and `death-certificates`. Each has EARS-style requirements, a design with the decisions and why, and a task list with the real status.

**Where specs and code diverge from the ideal.** The code was written first and the specs second, so the specs are a faithful record, not a plan that was followed. Their value here is the design documents, which capture decisions that are easy to lose: why `navigate` has no server execute, why verdicts require evidence, why the recall matcher needs brand *and* model. Unbuilt work is left as unchecked tasks (scanned PDFs, shared Houses, a link preview image for certificates) rather than hidden.

## Hooks: automation that earns its place

[`.kiro/hooks/`](../.kiro/hooks):

| Hook | Trigger | What it does |
|---|---|---|
| Run engine tests when engine code is saved | file save in `lib/engine`, `lib/domain` | The engine is the source of truth for every number, so it re-runs its tests on every edit. |
| **Block secrets in file writes** | before `fs_write`, `str_replace`, `fs_append` | Blocks anything shaped like a Groq, OpenRouter, Google, Supabase or GitHub secret, or a private key, from entering source, docs, tests or `.env.example`. Writes to the gitignored `.env.local` are allowed. |
| Schema changed | save of a migration | Reminds the agent that `SupabaseRepo`, the contract tests and the RLS verification must follow, and that the schema is not "live" until `npm run verify:supabase` passes. |
| New page checklist | creation of an app page | Checks vocabulary, navigation, empty state, reduced motion, data access through `HouseOp`, and a Playwright test. |
| Run unit tests after each spec task | task completion | A finished task is never left with a red test. |

The secret-blocking hook is the one with real teeth, so it has its own tests (`tests/unit/block-secrets.test.ts`, 12 cases). Reviewing it found a bug: the first version exempted any payload that merely *mentioned* `.env.local`, so a secret in a source file could have slipped through by including a comment. It now exempts a write only when every file the call targets is an env file, and there are tests for the sneaky and mixed cases.

Hooks activate at the start of a session, so they were registered late in this build and have not yet run live inside Kiro. The scripts themselves are tested.

## MCP

**Possession ships an MCP server** ([`mcp/server.ts`](../mcp/server.ts), documented in [MCP.md](MCP.md)). It gives an agent such as Kiro read-only tools over a House, using the same deterministic engine as the app, so the verdicts and numbers match exactly. It exposes no write or approve tool, so agents can investigate but only a human can exorcise. It is tested over a real stdio MCP connection.

**No MCP server was used to *build* this app.** Kiro protects `.kiro/settings/` from agent writes, so this repository does not ship a Kiro MCP config, and the agent did not work around that. Browser verification here used the Playwright test runner (162 end-to-end tests, including runs with the real extension loaded in Chromium, axe accessibility checks and phone and tablet layout checks) and a screenshot script.

To connect Kiro to the Possession server yourself, add the snippet in [MCP.md](MCP.md) to `.kiro/settings/mcp.json`. A browser MCP such as `@playwright/mcp` would also make a good demo beat, letting Kiro drive the running app. Only claim what you actually do on camera.

## What the process caught

Because every task shipped with tests, several real defects were found by the tests rather than by users:

- The auth guard treated `/loginx` and `/authority` as public pages.
- A blank `RATE_LIMIT=` in an env file became `Number("") = 0` and would have locked every user out. The limiter also allowed the first request even at a limit of 0.
- Two default model names had been retired, so the live Confessor silently fell back to canned answers. The fallback worked as designed and hid the problem until it was checked directly.
- The live model repeated its answer and leaked tool syntax until `navigate` was made a turn-ending tool.
- A toast covered the ghost tour's Next button for several seconds.
- The statement import's merchant grouping split "SPOTIFY P1A2B3C" from "SPOTIFY P9Z8Y7X".

## Reproducing the checks

```bash
npm test                  # 454 unit tests
npm run e2e               # 162 end-to-end tests
npm run verify:supabase   # proves row level security isolates two real users
```
