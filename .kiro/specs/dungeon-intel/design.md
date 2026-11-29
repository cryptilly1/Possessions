# Design: The Dungeon

## Principle
The engine decides. The language model explains. Every number on every Dungeon screen comes from `lib/engine`, so it is deterministic, tested, and identical in the demo and in the Confessor's answers.

## Pure functions (`lib/engine`)
| Function | Role |
|---|---|
| `monthlyDrain`, `drainSeries` | totals and the 12-month trajectory |
| `isDormant`, `monthsWithoutUse`, `mutation` | feeder signals |
| `feederVerdict` | evidence-aware verdict and next action |
| `wardStatus`, `expiryStatus`, `estimatedValueMinor` | coverage and licenses |
| `vitality` | score plus the list of penalties that explain it |
| `deriveAlerts` | alerts with deterministic ids (`rule:subjectId`) |
| `proposeRites`, `newProposals` | rites to put on the board, never duplicated |
| `computeRituals` | one omen per target at the earliest default still ahead |

## Why "can't tell" exists
`usageState` returns `in_use`, `dormant` or `unknown`, never a bare boolean. The House can only observe the browser, and only with the extension installed. A desktop app, a phone app or a smart TV leaves no trace there, so "no recorded use" must not be read as "unused". `dormant` needs a reason: the user confirmed it (valid 60 days, voided by any later use), or every channel the user says they use is one the House watches. Otherwise the answer is `unknown`, the verdict asks a question, no savings are claimed, vitality is untouched, and no rite is proposed. A wrong "cancel this" is the most expensive mistake the product can make, so the default is to ask.

## Why verdicts need evidence
A dormant feeder is only `SAFE TO EXORCISE` when the Dungeon can show a receipt and a cancel path. Otherwise it says what to find first. This is why Evidence is a first-class object and why the Cauldron Rite feeds the verdicts.

## Alerts survive re-scans
Alert ids are `rule:subjectId` (for example `ward:ward_macbook`). Dismissed and snoozed state is stored by id on the House, so recomputing alerts never resurrects something the user already handled.

## Recall matching (`lib/curses/cpsc.ts`)
Brand and model must both appear. A brand alone would flood the House with false curses, and a false curse teaches people to ignore real ones. The route (`/api/curses`) caches by brand for six hours, validates input with Zod, and rate limits per IP. A real CPSC recall is bundled as a fixture for tests and for when the public API is slow.

## Reactions ("the world moves")
| Trigger | Reaction |
|---|---|
| New evidence uploaded | `evidence.uploaded` event, then the Evidence Room chain and verdict update |
| Price edited upward | mutation recorded, alert raised |
| Ward within 30 days of expiry | `WARD WEAKENING` alert |
| Brand and model change on a ward | quiet recall scan (once per signature per session) |
| Exorcism completed | feeder moves to the Graveyard, recovered spend credited |

## Test strategy
Engine tests pin the demo numbers. Playwright walks House, Dungeon, Feeding Room and verdict, plus ward, curse, snooze, dismiss and the Evidence Room chain.
