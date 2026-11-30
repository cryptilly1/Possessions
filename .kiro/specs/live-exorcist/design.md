# Design: the live Exorcist

## One agent, three hosts

`extension/exorcist.js` is the whole agent, a UMD file with no dependencies.

- **The extension** injects it into the vendor's tab, again after each page load in that tab.
- **The sample store** (`app/demo-store/*`) imports it when the House opened that tab for a job and no extension is involved. The store is on the same origin, so it needs no permissions.
- **Unit tests** import the same file and run `read()` against jsdom pages.

`read(document)` is pure. It returns the patterns it sees, the single next action (`click`, `uncheck`, `choose`, or a `final` click), a confirmation if the vendor gave one, or `paused`. `summon()` runs the loop and the overlay: a shadow-DOM panel plus boxes over the marked elements. It persists its state through a transport, so it survives page loads.

## Flow

```
House: Send the Exorcist ──(human: rite todo → doing)──▶ job
  ├─ extension: postMessage → bridge.js → background → chrome.tabs.create → inject exorcist.js
  └─ no extension, sample store: localStorage job + named window → SampleExorcist imports exorcist.js
Vendor tab: read → act → settle → read …  ─▶ final click waits for a trusted click
Result ─▶ extension queue → bridge → House (ack)   or   localStorage inbox + BroadcastChannel → House
House: validate → Evidence (text file) → rite doing → review (agent) → "The Exorcist returns" → Seal (human: review → done)
```

## Trust boundaries

- **Job in.** The background accepts `exorcise-start` only from the connected House origin (`fromApp`) and re-validates the job.
- **Result out.** The background accepts `exorcist-result` only from the tab it gave that job id to. It overwrites the possession, rite and vendor fields from the stored job, so a page cannot redirect the evidence.
- **Into the House.** `parseResult` (`lib/exorcist/protocol.ts`) clips text, drops malformed fields, and refuses `cancelled` without `approvedAt` and `confirmationText`.
- **Human gates.** The reducer's gates are unchanged. Sending is the human approval (`doing`), the agent may only reach `review`, and sealing (`done`) is a human click.
- **Final click.** The approval handler ignores events where `isTrusted` is false.

## The Grimoire

`grimoire/atlas.json` gives a cancel URL, steps, a 1 to 5 difficulty and the known dark patterns for each vendor. Feeders without their own `cancelUrl`/`cancelSteps` fall back to it.

## Decisions

- **The seeded demo House is unchanged.** Practice adds a Northwind feeder, so the $50.96 story and its tests stay intact.
- **Shadow root mode is open.** Tests can reach the overlay, and the approval is protected by `isTrusted` instead.
- **Evidence is a plain-text record.** In local mode it is stored in the private bucket; in judge mode it is a session blob.
