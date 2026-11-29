# Design: The House and Quick Summon

## Architecture

```mermaid
flowchart LR
  UI[Pages and components] --> Provider[HouseProvider]
  Provider --> Repo{HouseRepo}
  Repo --> Session[SessionRepo: seed plus browser storage]
  Repo --> Supa[SupabaseRepo: Postgres with RLS]
  UI --> Engine[lib/engine: pure functions]
  Provider --> Reducer[applyOp: pure reducer]
  Session --> Reducer
  Supa --> Reducer
```

## Decisions

**Every change is a data operation (`HouseOp`).** Creating, updating, deleting, approving and clearing are plain serialisable objects applied by one pure reducer (`lib/domain/ops.ts`). Both repositories use it. This is why the demo store and the Supabase store cannot drift apart, and why the Confessor can later *propose* an operation that a human confirms.

**`SupabaseRepo` diffs, it does not translate.** It loads the House, applies the reducer, then writes only the rows that changed. One tested code path instead of a second implementation of every operation.

**Entities are `(house_id, id, data jsonb)` rows.** Zod validates `data` on read, and invalid rows are skipped rather than crashing the House. Real columns exist only for ownership and RLS.

**The engine never touches the clock.** Functions take `now`, so tests are deterministic and the same snapshot always gives the same answer.

**Seed data is built relative to `now`**, so "ward expires in 18 days" is true whenever the demo is opened.

## Data model
`Possession` is a discriminated union on `kind`. Feeders carry `priceHistory`, `lastUsedAt`, `cancelUrl`, `cancelSteps`. Wards carry `startsAt`, `expiresAt`, `serial`, `model`. Money is `amountMinor` plus `currency`.

## Test strategy
- Engine: table-driven Vitest cases using the demo numbers ($50.96 drain, 9 months unused, 18 days to expiry).
- Repos: one shared contract suite, run against `SessionRepo` and against `SupabaseRepo` over an in-memory fake client.
- UI: Playwright against the production build in demo mode.
- Real RLS: `npm run verify:supabase` signs up two throwaway users against the live project and tries to cross the boundary.
