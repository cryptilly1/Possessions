# Devpost submission

Paste each section into the matching Devpost field. Fill in the three links before submitting.

- **Project name:** Possessions
- **Category:** Costume Contest
- **Tagline (one line):** A haunted house for everything that quietly drains your money: it scares you for real reasons, then walks you out.
- **Vercel URL:** https://possession-five.vercel.app
- **Demo:** `<Vercel URL>`, no login needed
- **Video:** `<YouTube or Vimeo URL>`, under 3 minutes
- **Code:** https://github.com/cryptilly1/possession (MIT)

---

## Inspiration

Everyone has a few. A free trial that turned into a charge. A streaming service nobody has opened since spring. A warranty that ran out a week before the laptop died. A recall on a charger in a drawer. None of it is dramatic, which is exactly why it keeps feeding.

Money apps treat this as a spreadsheet problem, and spreadsheets are easy to ignore. We wanted the opposite: something that makes you *feel* it, then makes the fix one click away. So we built a haunted house, where every scary thing is a real thing and every scare comes with the way out.

## What it does

Possession turns your subscriptions, warranties, recalls and receipts into a haunted House:

- **Feeders** are subscriptions. **Wards** are warranties and coverage. **Hexes** are product recalls matched to things you own. **Evidence** is your receipts.
- **The Dungeon** investigates. Its verdicts come from a deterministic engine, not a model. When it cannot see whether you use something, like a desktop app, it asks you instead of guessing.
- **The live Exorcist** walks a vendor's cancel flow for you, one visible step at a time. It names each dark pattern on screen: confirmshaming, retention bait, false urgency, pre-ticked traps, forced surveys, disguised exits, pause traps and roach motels. It **stops before the final click until you approve it**. The vendor's confirmation number comes back as evidence.
- **A Ward at the door** is pre-purchase protection. On a subscription checkout it shows the real yearly cost, the date the trial turns into a charge, and how hard leaving will be. **Possess with protection** adds it to your House with a reminder two days before the first charge.
- **The Grimoire** is an open atlas of how to cancel 29 vendors. It gives a 1–5 difficulty and the steps, and it names a trick only when there is a public record (an FTC, DOJ or state attorney general action) to cite.
- **Claims that pay out:** a recall or warranty becomes a ready-to-send packet with what is missing named. Mark it filed, record the refund or replacement, and the money counts in the Graveyard.
- **Death certificates:** every exorcised subscription gets a parchment certificate (cause of death, the tricks it tried, a wax seal), downloadable as an image or shared as a link that needs no account.
- **The Confessor** is a mirror you can talk to ("Mirror, mirror, what can I exorcise?"). It answers from the same engine through tools, so its numbers always match the app. Anything it saves waits for your confirmation.
- **The Cauldron** reads a dropped receipt with a vision model. **The Séance** finds subscriptions in your mailbox. A **browser extension** catches checkouts.
- **The horror is real craft:** a 3D walk up to the House, WebGL jumpscare faces, presences that watch your cursor, bats, a blood moon, and burn and drag-under effects. A fright level goes from Calm to Terrifying, and Calm and reduced motion switch the scares off completely.

**Human gates are enforced in the reducer, not the UI.** An agent can propose and prepare. Only a human can approve or finish anything high-risk, whether it comes through the app, the Confessor, the extension or the MCP server.

## How we built it

- **App:** Next.js 16 and React 19, Tailwind 4, zustand and zod. One pure reducer (`HouseOp`) applies every change. The same reducer runs against browser storage for the no-login demo and against Supabase (Postgres with row level security, private storage) for real accounts.
- **Engine:** pure TypeScript for drain, dormancy, verdicts, vitality, rituals, claims and certificates. The language model explains. It never computes.
- **AI:** Groq for the Confessor (tool calling, streaming, with a deterministic fallback when offline), Whisper for voice, and a vision model for receipts. Recalls come from the live CPSC API.
- **The Exorcist and the Ward:** plain JavaScript files that run in three places: injected by a Manifest V3 extension, loaded by the sample store when no extension is installed, and imported by the unit tests. The final click needs a trusted user event, so a page script cannot approve it.
- **Horror:** three.js and React Three Fiber for the entrance, raymarched GLSL faces for the jumpscares, Web Audio for synthesized stings alongside CC0 recordings, and SVG for the certificates.
- **MCP:** Possession ships a read-only MCP server, so an agent can investigate a House: what is draining it, what is safe to exorcise, how to cancel a vendor. It has no write tools, by design.
- **Tests:**
  - 471 unit tests (Vitest)
  - end-to-end tests (Playwright), including runs with the real extension loaded in Chromium, axe accessibility checks on every page, and phone and tablet layout checks

## How Kiro helped

- **Steering** kept three rules in front of the agent on every change: every themed word must map to a real concept and come with a next action, a human makes every high-risk decision and the model never computes, and secrets never enter source. Those rules became code: the reducer's gate, pre-formatted tool outputs, and the env-only keys.
- **Specs:** 11 specs (requirements in EARS style, design, tasks) document each feature, from the House to the live Exorcist and death certificates. To be honest, most were written alongside or after the code, as a record of decisions. Unbuilt work stays as open tasks.
- **Hooks** are set up to run the engine tests when engine code is saved, run the unit tests after each spec task, add a checklist to every new page, and **block secrets from being written into source**. Hooks load at the start of a session and were added late, so they have not yet run live in this build. The secret-blocking script has its own 12 tests. Reviewing it caught a bypass in its first version, which those tests now cover.
- **The agent** built the app task by task, with tests after each. The tests caught real bugs before any user did: lookalike public routes in the auth guard, a blank rate limit that would have locked everyone out, a retired model name, and a reference number read wrong because block text ran together.
- **MCP:** Kiro can connect to Possession's own MCP server and ask "what's draining my House?" or "how do I cancel Spotify?".

## Challenges we ran into

- **Scary, but never a barrier.** Every scare has a reason (a real recall, a House left unattended too long), a cooldown, and a card with the next step. Calm and reduced motion switch it off completely, and automated browsers never see it.
- **An agent that clicks for you without clicking too far.** The Exorcist acts only on controls that lead toward cancelling, never presses "keep" or "pause", stops at the last step, and treats "paused" as not cancelled.
- **Being fair to real companies.** The Grimoire names a trick on a real vendor only with a public record, and the test suite fails otherwise.
- **One codebase, two homes.** Every operation goes through one reducer, so the browser-only demo and the Supabase House cannot drift.

## Accomplishments that we're proud of

- The full loop from scare to money works: catch it at checkout, investigate it, walk out of it with proof, claim what you are owed, and share the death certificate.
- The theming is the information architecture, not a skin. Every word maps to something real, and every page says plainly what it is.
- Accessibility: automated WCAG 2.1 AA checks (axe) pass on every page and in the main overlays, there is a skip link, the main actions are tested by keyboard, and there is a real off switch for the horror. Automated checks catch only part of what matters, so screen reader passes are still done by hand.

## What we learned

- Fear motivates only when it is followed immediately by an easy action. The card after a jumpscare matters more than the scare.
- Language models are good at explaining and bad at arithmetic. Keeping every number in a deterministic engine made the Confessor trustworthy.
- Writing the safety rules down as steering, then enforcing them in one place, was the difference between "the UI hides that button" and "it cannot happen".

## What's next for Possession

- More of the Grimoire, written by the community, with a monthly check that each cancel page still answers.
- The Exorcist on more real vendors, with per-vendor hints from the Grimoire for flows the rules miss.
- Shared Houses for families, and reminders to chase a filed claim.
- A link preview image for death certificates.

## Built with

nextjs · react · typescript · tailwindcss · three.js · react-three-fiber · glsl · web-audio · zustand · zod · supabase · postgresql · groq · whisper · cpsc-api · chrome-extension · manifest-v3 · model-context-protocol · playwright · vitest · axe-core · kiro
