---
inclusion: always
---

# Project structure and conventions

- One codebase, two modes via `NEXT_PUBLIC_APP_MODE`: `judge` (Vercel, seeded House in browser storage, no login) and `local` (Supabase).
- The UI talks to a `HouseRepo` (`lib/repo`). `SessionRepo` for judge, `SupabaseRepo` for local. Every change is a `HouseOp` applied by the pure reducer in `lib/domain/ops.ts`.
- Pure logic lives in `lib/engine` and is covered by Vitest. Run `npm test`.
- End-to-end spine tests live in `tests/e2e` (Playwright, judge mode, mocked AI). Run `npm run e2e`.
- shadcn/ui (Base UI flavour: `render` prop, not `asChild`) is for structure only. Theme tokens are in `app/globals.css`.
- Dates are ISO strings. "Days until" counts UTC calendar days.
