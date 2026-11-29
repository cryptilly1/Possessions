# Design: Exorcise and the Rites board

## One gate
`canTransition(rite, to, actor)` in `lib/engine/rites.ts` is the only place the rules live. The reducer (`rite.transition`) calls it for every change, so approving from the Rites board, from a Confessor tool, or from a future API goes through the same check.

```mermaid
stateDiagram-v2
  [*] --> todo
  todo --> doing: approve (human, if high risk)
  todo --> rejected
  doing --> review: packet prepared
  doing --> rejected
  review --> done: execute (human, if high risk, approved, no open question)
  review --> doing
  review --> rejected
  rejected --> todo: reconsider
  done --> [*]
```

## Risk
`exorcise` and `claim_prep` are high risk. `renew_prep` is low risk, so an agent may approve and prepare it.

## Agent inbox
A rite may carry `inbox: { question, options?, answer? }`. "Prepare the packet" on a renewal or claim rite sets the question and stays in Doing. Answering resumes and moves the rite to Review. The reducer refuses `done` while a question is unanswered.

## Idempotent proposals
Rite ids are `rite:<type>:<subjectId>`. `intel.sync` only adds ids that are not already on the board, so re-scans, reloads and the provider's automatic sync never create duplicates.

## The payoff
`rite.transition` to `done` for an exorcism updates the feeder in the same reducer call: `status: defeated`, `defeatedAt`, `recoveredMinor = 12 x monthly`. It also returns an `exorcism.completed` event, which the provider turns into a toast. One atomic change, so a refresh can never show a half-exorcised feeder.

## What Possession does not do
It never cancels a real subscription. The Review packet lists the steps and links the cancel page. A browser extension may assist later, after approval. The product is honest that the last click is the human's.

## Test strategy
- Engine unit tests: legal and illegal transitions, agent refusal, unapproved execution, open questions.
- Repo contract (both repos): execute without approval fails, agent cannot approve, full exorcism moves Adobe to the Graveyard with `recoveredMinor = 1999 x 12`, inbox pause and resume.
- Playwright: approve, prepare, execute, then verify the Graveyard total, the drain, and the inbox pause.
