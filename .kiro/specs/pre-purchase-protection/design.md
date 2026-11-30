# Design: pre-purchase protection

`extension/guardian.js` (UMD) holds `assess(candidate, excerpt, grimoireEntry)`, `lookup()` (domain first, then name), `protection()` and `show()`, the shadow-DOM panel.

- **With the extension.** `reportActiveTab` (the popup button) and the optional all-sites `content.js` already run `detect.js`. The background assesses the checkout using `extension/grimoire.json`, and the panel appears on the page. Possess with protection sends `guardian-protect`. The background re-validates it, queues it under `protections`, drops the matching pending haunt, and nudges open House tabs. `bridge.js` delivers `possession:protections`, and the House acks.
- **Without it.** `SampleGuardian` on `/demo-store/checkout` waits briefly for the bridge's hello. If none comes, it imports the same two files and posts to a same-origin inbox that `GuardianHost` drains.
- **In the House.** `protectionPlan()` (`lib/guardian/protocol.ts`) is pure: protection → `NewPossession` plus a ritual. `GuardianHost` applies `possession.create` (with `fromHauntId` when a haunt is waiting), `ritual.create` and an activity entry.
- **Grimoire copy.** `npm run grimoire:sync` writes `extension/grimoire.json`. A unit test fails if it drifts.
- **Trust.** The protect button ignores untrusted clicks, so the shop cannot sign the person up. Origins must be bare, and cancel URLs must be https or an app path.
