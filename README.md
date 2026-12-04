# Possession

**A haunted intelligence system for everything that quietly drains your money or leaves you exposed.**

Subscriptions become **feeders**. Warranties become **wards**. Recalls become **hexes**. Receipts become **evidence**. The **Dungeon** investigates, and you **exorcise** what should not survive.

The horror vocabulary is the information architecture, not a skin: each term maps to a real concept (see [docs/PRODUCT.md](docs/PRODUCT.md)), and every scary headline ships with an obvious next action.

> Built for the Kiroween (Costume Contest) hackathon.
> Live demo (no login needed): **https://possession-five.vercel.app**

## Try it (no login)

The hosted demo needs no account. It opens a seeded House that lives only in your browser. **Reset demo** in the sidebar restores the story.

A 3-minute path through it:

1. **The House** (`/house`): vitality, monthly drain ($90.96), and something moving.
2. **Enter the Dungeon**, then the **Feeding Room**: Adobe Creative Cloud has been paid for 9 months without use. Verdict: `SAFE TO EXORCISE`, with a cancel-before date.
3. **Rites** (`/dungeon/rites`): approve, let the agent prepare the packet, then execute. Only a human can execute a high-risk rite. The money lands in the **Graveyard**, and every exorcised feeder gets a **death certificate**: an image to download, and a link anyone can open.
4. **The sample checkout** (`/demo-store/checkout`): a Ward at the door shows when the first charge lands, the yearly cost, and how hard leaving is. **Possess with protection** adds it with a ritual two days before the first charge.
5. **The Grimoire** (`/grimoire`): an open atlas of how to cancel 29 vendors, with a 1 to 5 difficulty and only the tricks on the public record. Ask the Confessor "How do I cancel Hulu?".
6. **Practice on the sample store** (top of the Rites board): the live Exorcist opens a sample vendor in a new tab, walks its cancel flow, names each dark pattern on screen, and waits for your click before the last step. It brings the confirmation number home as Evidence.
7. **Wards** (`/wards`): the MacBook's warranty expires in 18 days.
8. **Hexes** (`/hexes`): a laptop adapter matched to a real CPSC recall. **Prepare the claim** builds the packet (recall number, model, remedy, the official notice, and what is missing). Mark it filed, record the replacement, and the money shows in the **Graveyard**.
9. **The Cauldron Rite**: drag any receipt image onto the page. The app becomes an underground dungeon, the Exorcist stirs while the document is actually read, details rise as gems, and a prefilled form appears.
10. **The Confessor** (header button): ask what is draining you, what you can exorcise, or say "I just bought…".

### See the hex scare yourself

A hex is a real product recall (from the US CPSC) matched to something you own. It is only checked for a **Ward** that has **both a brand and a model**.

- **Instant:** open `/hexes` in a fresh tab. The seeded Toshiba laptop is already hexed, and about 1.6 seconds later the scare fires: "Your Toshiba Satellite laptop is hexed."
- **Add your own hexed item:** press **Quick Summon**, choose **Ward**, then **Electronics**, then start from scratch. Fill in:

  | Field | Enter |
  |---|---|
  | Name | `Galaxy Note 7` |
  | Brand | `Samsung` |
  | Model | `Galaxy Note 7` |

  Leave the rest as it is (coverage starts today and lasts 12 months) and press **Summon**. About 1.5 seconds later: "Your Galaxy Note 7 is hexed." Press **See what to do** for the recall notice and the remedy.
- **If the live recall feed is slow:** the app falls back to one bundled real recall. To see a hex with no network, use Brand `Toshiba` and Model `PA1750-04`.

If the scare does not appear: an unrequested scare happens at most once every 2 minutes (the hex is still recorded on `/hexes`), the fright level must not be **Calm**, reduced motion must be off, and both the brand and the model have to appear in a real recall's text, so a made-up model such as `XQ-9000` matches nothing. Very short or generic models can match more than you expect. **Reset demo** in the sidebar puts everything back.

## What is real

| Area | Status |
|---|---|
| House, Quick Summon, Feeders, Wards, Hexes, Rituals, Graveyard | Built |
| Dungeon: Feeding, Evidence and Graveyard rooms, alerts, re-scan | Built |
| Rites board with agent inbox and human-only execution | Built |
| Confessor (Groq, tools, streaming, confirm-before-save, voice input) | Built. Falls back to deterministic answers if the model is down or rate limited |
| Real recall matching against the CPSC API | Built |
| Cauldron Rite: drag a receipt, vision-model OCR, review form | Built. PDFs are read as text. Scanned PDFs are not supported |
| Statement CSV import, found entirely in the browser | Built |
| Haunts review, Evidence page, Sanctum, plans, onboarding, ghost tour | Built |
| Accounts (Supabase, email and Google), RLS, private file storage | Built, local mode only |
| Séance: finds subscriptions in a mailbox | Built. The demo uses a built-in mailbox. Locally it connects to Gmail (It can read the text of bill emails and attached PDF receipts, in memory, and keeps none of it). The Gmail connection is tested against a real Google account. |
| Browser extension: catches subscription checkouts | Built and tested by loading the real files into Chromium. Loads unpacked (not on the Chrome Web Store). Reports checkouts only, not which sites you visit |
| Pre-purchase protection: trial and price warning, leaving difficulty, Possess with protection | Built. Through the extension on detected checkouts, and on the sample checkout without it |
| Shareable death certificates for exorcised feeders (PNG and a public link) | Built. The link carries only what is printed on the certificate, so it works with no account or server |
| Claims that pay out: claim packets for wards and recalls, filed → paid or denied, money back tracked in the Graveyard | Built. The packet is copied or downloaded and sent by you. Possession does not submit claims to providers |
| The Grimoire: open cancellation atlas (`grimoire/atlas.json` + JSON Schema), page, `cancel_guide` tool for the Confessor and MCP | Built. 29 vendors. Steps and URLs are written by hand and vendors change them, so they can go stale |
| Live Exorcist: walks a cancel flow, names dark patterns, waits for your click, saves the confirmation | Built. Works on any site through the extension, and on the sample store without it. Rule-based, so some real flows will stop it, and it then says so and lets you finish by hand. **Tested on the sample store, not on a real vendor's site** |
| Family and Organization workspaces | **Not built.** Shown as "Arriving" |
| Checkout and payments | **Not built.** Plans are selectable for free, limits are still enforced |

Nothing is marked "connected" unless a real connection exists.

## Two run modes, one codebase

`NEXT_PUBLIC_APP_MODE` picks the mode:

- **`judge`** (default, the hosted demo): no accounts, no database. The seeded House is kept in browser storage.
- **`local`**: real Supabase accounts, database and storage, with row level security. Every page requires a session, and the AI, curse, extraction and account endpoints return 401 without one.

The UI talks to a `HouseRepo` interface. Every change is a plain data operation applied by one pure reducer, so the demo store and the Supabase store cannot drift apart.

## Run it locally

```bash
npm install
cp .env.example .env.local     # fill in what you have; nothing is required for demo mode
npm run dev                    # http://localhost:3000
```

For `local` mode: create a Supabase project, run `supabase/migrations/0001_init.sql` in its SQL editor, set the Supabase variables and `NEXT_PUBLIC_APP_MODE=local`, then:

```bash
npm run verify:supabase        # proves RLS isolates users and the file bucket is private
```

### Environment

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_APP_MODE` | `judge` or `local` |
| `GROQ_API_KEY`, `GROQ_CHAT_MODEL`, `GROQ_VISION_MODEL` | Confessor and document reading. Without a key the app uses deterministic answers |
| `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` | Optional fallback model |
| `CONFESS_RATE_LIMIT`, `CONFESS_RATE_WINDOW_SECONDS`, `EXTRACT_RATE_LIMIT` | Per-IP limits |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Local mode |
| `SUPABASE_SERVICE_ROLE_KEY` | Local mode, server only. Used for account deletion. Never set it on the public demo |

Secrets are read only on the server and are never committed. Only `.env.example` is tracked.

## MCP server

Possession ships a **read-only MCP server** so an agent such as Kiro can investigate a House: what is draining it, what is safe to exorcise, which wards are weakening. It exposes no write or approve tools, so the human-gate rule holds across MCP, and it honours your AI-privacy settings. See [docs/MCP.md](docs/MCP.md).

```bash
npm run mcp -- path/to/possession-export.json   # export from Sanctum
```

## Submission

- [docs/DEMO_SCRIPT.md](docs/DEMO_SCRIPT.md) is the shot list and voice-over for the video, under 3 minutes.
- [docs/DEVPOST.md](docs/DEVPOST.md) has the Devpost text.
- [docs/TESTING.md](docs/TESTING.md) is the manual test guide, top to bottom.
- `npm run extension:zip` packs the browser extension into `dist/possession-extension.zip`.

## Tests

```bash
npm test               # unit tests (Vitest)
npm run e2e            # end-to-end (Playwright, demo mode, deterministic AI), including axe accessibility and phone/tablet layout checks
npm run typecheck && npm run lint
```

The unit tests cover the engine (drain, dormancy, mutations, wards, verdicts, vitality, alerts, rites, rituals), the reducer, both repositories against one shared contract, the Confessor's tools and privacy gating, the API routes, the Cauldron's state machine, CSV analysis, and the auth guard. The end-to-end suite walks the demo story.

The automated suite uses a labelled stand-in for the document reader. The live vision model was verified separately by hand with real images.

## How it works

- **Engine** (`lib/engine`): pure, deterministic, tested. The language model explains; it never computes or invents a number.
- **It asks instead of guessing**: the House can only watch your browser, so a service you use as a desktop or phone app is never called "unused" on silence. It says `CAN'T TELL IF YOU USE IT` and asks you. Only your confirmation, or full visibility of where you use it, unlocks `SAFE TO EXORCISE`.
- **Human gates**: agents propose and prepare. A rite cannot reach `done` without approval, and high-risk rites cannot be approved or executed by an agent. This is enforced in the reducer, not the UI.
- **Confirm before save**: the Confessor's write tools only return proposals. A card asks you to confirm.
- **Privacy**: Sanctum controls which categories the Confessor can read. Tools refuse hidden categories.
- **Prompt-injection hygiene**: document text, names and notes are treated as data, trimmed, and wrapped in rules that tell the model to ignore instructions inside them.

## Built with Kiro

The [`.kiro/`](.kiro) directory is part of the repo:

- **Steering** (3 documents): the vocabulary rules, the human-gate and no-secrets rules, and the project conventions. They shaped the code.
- **Specs** (11): House, Dungeon, Rites, Confessor, the Cauldron Rite, Séance and Haunts, the live Exorcist, pre-purchase protection, the Grimoire, claims, and death certificates, each with requirements, design and tasks. They were written from the built system, and unbuilt work is left as open tasks.
- **Hooks** (5): engine tests on save, a tested hook that blocks secrets from being written into source, a migration checklist, a new-page checklist, and tests after each spec task.

[docs/KIRO.md](docs/KIRO.md) is an honest account of what each feature did, including what it did not do (no MCP server was used to build this).

## License

MIT. See [LICENSE](LICENSE).
