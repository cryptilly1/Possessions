# Design: claims

- **Data.** `Rite.claim` is optional, with `kind`, `status`, dates, `reference`, `outcome`, `amountMinor`, `currency` and `note`. Rites are stored as JSON rows in Supabase, so there is no migration.
- **Reducer.** `claim.update` (`lib/domain/ops.ts`) enforces the status order and the paid-needs-outcome-and-value rule. It logs activity, emits `claim.paid`, and lifts the curse when asked. It only applies to `claim_prep` and `renew_prep` rites.
- **Engine** (`lib/engine/claims.ts`), all pure:
  - `claimPacket()` builds the lines, gaps, steps, official link and the text export.
  - `claimTotals()` sums the paid claims.
  - `openClaimRite()` finds the claim still being worked on. `latestClaimRite()` keeps a finished one on screen.
- **UI.** `ClaimHost` is mounted in the shell. It opens from Curses ("Prepare the claim"), from the details drawer ⋯ ("Prepare a claim") and from rite cards ("Open the claim packet").
  - Actions run as a chain of ops: propose the rite if none is open, approve it (human), update the claim, answer any open agent question, mark it prepared (agent), then done or rejected (human).
- **Money.** The Graveyard shows "Money back from claims" next to "Recovered so far". `house-provider` shows a toast and plays a soft sound on `claim.paid`.
