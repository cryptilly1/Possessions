# Tasks: The House and Quick Summon

Status reflects the repository as built. Each completed task has tests.

- [x] 1. Domain types in Zod, money in minor units (`lib/domain/types.ts`)
- [x] 2. Pure engine: drain, lifetime spend, dormancy, mutation, drain series (`lib/engine/feeders.ts`) _R1, R4_
- [x] 3. Seed House built relative to now (`lib/seed.ts`) _R5.1_
- [x] 4. `HouseOp` reducer and `HouseRepo` interface _R5.3_
- [x] 5. `SessionRepo` with corrupt-storage recovery _R5.1_
- [x] 6. `SupabaseRepo` (diff and persist), migration with RLS, verification script _R5.2_
- [x] 7. House page: vitality, drain chart, activity, possessions table _R1, R2_
- [x] 8. Quick Summon wizard, presets, validation, edit mode _R3_
- [x] 9. Price-change history recorded as a mutation _R3.4_
- [x] 10. Playwright: summon, edit, search, delete, reset, persistence across reload
- [ ] 11. Multi-currency totals (feeders in other currencies are listed but not summed)
- [ ] 12. Shared Houses for Family and Organization plans
