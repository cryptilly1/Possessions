# Design: The Confessor

## Flow

```mermaid
sequenceDiagram
  participant UI as Dock (useChat)
  participant API as /api/confess
  participant M as Groq, then OpenRouter
  participant T as Toolkit (engine)
  UI->>API: messages + House snapshot
  API->>API: validate, size cap, rate limit, privacy gate
  alt model available
    API->>M: instructions + tools
    M->>T: tool calls
    T-->>M: formatted engine results
    M-->>UI: streamed text, proposal or navigate
  else no key, limit hit, or provider fails before content
    API->>T: same tools, rule-based intent
    T-->>UI: streamed deterministic answer
  end
```

## Decisions

**The client sends the snapshot.** The server stores no House. In the demo there is no database, and in local mode the browser already holds the signed-in user's House. Both go through the same path. The server validates the snapshot with the same Zod schema and rejects anything over 600 KB.

**Tools return formatted strings.** `monthly_drain` returns `"$50.96 / month"`, not `5096`. The model copies, it does not format or add. This removed a whole class of wrong-number answers.

**Write tools return proposals.** `propose_possession` and `propose_ritual` run the real validation (`buildPossession`) and return `{ type: "proposal", op }`. The UI renders a card. `apply` is only called from the Confirm button.

**`navigate` has no server execute.** A tool without a result ends the turn. Early testing showed the model calling `navigate` repeatedly and repeating its answer. Ending the turn on it fixed that, and the client renders the button from the tool's input.

**Peek before committing to a provider (`forwardOrFail`).** Chunks are held until the first content chunk. An error before that moves to the next provider or to the canned answer, and nothing partial reaches the client. An error after content passes through.

**Privacy lives in the tools.** `runTool` checks the allowlist before running anything, and tools that mix categories (for example `upcoming_rituals`) filter per possession kind. `house_summary` needs the dungeon category only, so it cannot leak feeder data.

## Models
Chat: `openai/gpt-oss-120b` on Groq with low reasoning effort. Fallback: a free OpenRouter model. Names are environment variables because model catalogues change. Two defaults in this repo's history were retired, which is why the deterministic fallback exists.

## Test strategy
- Unit: intents, purchase parsing, every tool, privacy per category, proposals never write, route behaviour (validation, size, rate limit, off switch, fallback), and `forwardOrFail` over synthetic streams.
- Playwright: answers with engine numbers, proposal cards, confirm and decline, ritual offer, Dungeon sheet, privacy refusal. Run against the deterministic path so the suite does not depend on a network.
- The live model was exercised by hand against the same tools.
