# Design: the Grimoire

- **Data.** The atlas is `grimoire/atlas.json` (29 vendors), described by `grimoire/atlas.schema.json` for contributors. `lib/grimoire/index.ts` validates it with zod at import time: strict keys, unique ids, https or app-path cancel URLs, and the rule that tricks on a real vendor need sources. A bad edit fails the build and the tests.
- **Lookup.** `grimoireFor()` matches a name or alias exactly. `searchGrimoire()` ranks exact name or domain matches, then prefix, then substring, then a vendor name inside a sentence ("cancel my spotify account").
- **Page.** `app/(app)/grimoire/page.tsx` has search, three filters (all, hard to leave, in my House), and a card per vendor.
- **Tool.** `cancel_guide` lives in `lib/confessor/toolkit.ts`, so the live Confessor, the deterministic Confessor and the MCP server share one implementation. Its category is `feeders`, because the answer says whether the vendor lives in your House.
  - The canned intent comes from `cancelTarget()`. It only matches "how do/can/would/should I cancel/leave/quit/... X", so "cancel Adobe" still means the House's own exorcise flow.
- **Honesty.** Steps and URLs are written by hand. Tricks are only listed for real vendors when a regulator's or court's public record exists: Adobe (FTC/DOJ 2024 complaint, disputed), Amazon Prime (FTC 2025 settlement) and SiriusXM (New York AG 2023 suit). The sample store lists all its tricks, because they are built in on purpose.
