# Design: The Cauldron Rite and Evidence

## A state machine, driven by the real request

```mermaid
stateDiagram-v2
  [*] --> closed
  closed --> dragging: file dragged over the window
  dragging --> closed: dragged out
  dragging --> absorbing: drop
  closed --> absorbing: file picker
  absorbing --> stirring: document in the pot
  stirring --> emitting: answer in AND minimum stir elapsed
  stirring --> error: reader failed AND minimum stir elapsed
  emitting --> form: gems released
  error --> absorbing: retry
  error --> form: fill by hand
  absorbing --> form: skip
  stirring --> form: skip
  emitting --> form: skip
```

`lib/cauldron/machine.ts` is pure and tested without a browser. It carries an `attempt` counter so a late answer from an abandoned attempt is ignored, and it refuses to overwrite a form the user is already editing.

## The scene
`components/art/cauldron-scene.tsx` is layered SVG (stone wall, barred arch, torches, shelf, floor, iron cauldron, fire, brew, Exorcist) with moods: idle, ready, absorb, stir, emit, error, calm. Only transforms and opacity animate. The overlay positions the falling document and the gems as percentages of a fixed-aspect box, so they line up with the pot at any window size. All looping animation is disabled by `prefers-reduced-motion`.

## Reading documents (`/api/evidence/extract`)
- Images go to a Groq vision model. PDFs are read as text (`unpdf`) and structured by the chat model, because the vision model cannot read PDFs.
- The model is asked for one JSON object with nulls for unknowns. `normalizeExtraction` validates dates, money, currency and enums, drops anything invalid, strips control characters and caps lengths.
- Without a key or in tests the route uses a clearly labelled file-name stand-in, and that stand-in only recognises specific demo names.
- Photos are shrunk in the browser first, so uploads stay under the limit.

## From fields to a form
`fieldsToSummonValues` maps fields to the same form the Quick Summon wizard uses (`SummonFields`), and the same `buildPossession` validates the result. One form, one set of rules.

## Statements
`lib/evidence/csv.ts` parses quoted fields and delimiters, reads US and EU number formats, reads dates unambiguously where it can, and groups charges by a normalised merchant. A subscription needs at least two charges at a regular interval with amounts within 25 percent. The whole analysis runs in the browser.

## Storage
Demo: the file is kept in the browser's own database (IndexedDB) and survives a reload; it never leaves the browser. Local: the private `evidence` bucket under `{houseId}/`, protected by RLS, read with the signed-in user's own session. Either way the file is read in the page and shown in an in-app viewer (`components/evidence/evidence-viewer.tsx`): PDFs and safe images are displayed, text is shown as plain text, other types are download only, and only PDFs and safe images can be opened in a new tab, so a file can never run scripts at the app's address.

## Test strategy
Unit: machine transitions, gems, normalisation, CSV, the route (mock reader, validation, limits). Playwright: the whole ritual including gems, form, error, retry, skip, picker, reduced motion, plan gating, statement import and haunts. The live vision model was verified by hand with real receipt images.
