# Possession — Product Overview

**Possession** is a haunted intelligence system for everything that quietly drains your money or leaves you exposed.

Subscriptions become **parasites**. Warranties become **wards**. Recalls become **curses**. Receipts become **evidence**. **The Dungeon** investigates. You **exorcise** what should not survive.

This is not a Halloween skin on a tracker. The horror vocabulary **is** the information architecture — it explains financial and ownership behavior that is otherwise boring and easy to ignore.

---

## 30-second pitch

People lose money to things they forgot they pay for, lose protection when warranties lapse unnoticed, and get blindsided by recalls on products they own. Possession makes that quiet harm visible: feeders that drink your lifeforce (money), wards that keep you safe, curses that mark dangerous objects, and a Dungeon that investigates until you get a clear next action — including a human-gated **exorcism** of waste.

**Who it’s for:** individuals (and later households) who want one place to see what they own, what they’re paying for, and what might hurt them — without another lifeless finance dashboard.

**Category framing (Kiroween):** Costume Contest — spooky elements enhance function; the metaphor is structural.

---

## What Possession does

1. **Summon / Inventory** — Log what you own and pay for (manual, OCR evidence, mailbox, Confessor, browser haunt detections).
2. **Signal** — Surface drain, mutations, weakening wards, curses, dormant feeders, and overlapping obligations.
3. **Act** — Reminders (rituals/omens), guided exorcism / claim prep, and human-gated rites proposed by agents.

```mermaid
flowchart LR
  summon[Summon_Evidence]
  house[The_House]
  dungeon[The_Dungeon]
  verdict[Verdict]
  rite[Human_gated_Rite]

  summon --> house
  house --> dungeon
  dungeon --> verdict
  verdict --> rite
```

---

## Product vocabulary (IA, not decoration)

| Reality | Possession term | What the user sees |
|--------|------------------|--------------------|
| Active subscription | **Feeder / Parasite** | `FEEDING` — monthly drain + lifetime consumed |
| Paying but unused | **Dormant creature** | Still alive; “fed for N months without use” |
| Price increase | **Mutation** | `THE CREATURE HAS GROWN` — old → new price |
| Upcoming renewal | **Ritual** | `RENEWAL RITUAL IN N DAYS` |
| Trial flipped to paid | **Failed exorcism / escaped** | Trial ended; the creature survived |
| Warranty / coverage | **Ward** | `WARD ACTIVE UNTIL …` / `WARD WEAKENING` |
| Safety recall match | **Curse** | `CURSED OBJECT DETECTED` |
| Receipt, invoice, PDF, email | **Evidence** | Proof that unlocks identity, wards, cancel paths |
| Cancelled / expired / recovered | **Defeated** | Graveyard entry + money recovered |
| Ownership health | **Vitality / Blood** | Dungeon vital meter |
| Cancel a wasteful feeder | **Exorcise** | Rite with verdict e.g. `SAFE TO EXORCISE` |
| AI assistant | **The Confessor** | Confess purchases; ask; get guidance |
| Intelligence hub | **The Dungeon** | Investigation rooms — not a second dashboard |
| Home overview | **The House** | Living world; quiet until something moves |
| Create / ingest item | **Summon** | Quick Summon, evidence drop, Confessor propose |
| Mailbox import | **Séance** | Connect mail → surface haunt candidates |
| Browser detection | **Haunt** | Checkout / sub page candidate for review |

Tone rule: **scare when severity demands it; always make the next tap obvious.** Mischief (ghost guide, wry errors) is welcome. Confusion is not.

---

## Main surfaces

| Surface | Path | Purpose |
|--------|------|---------|
| The House | `/house` | Living overview — vitality pulse, recent movement, searchable possessions |
| Feeders | `/feeders` | Recurring parasites and dormant creatures |
| Wards | `/wards` | Warranties, licenses, IDs, coverage spells |
| Curses | `/curses` | Recall / safety curse matches |
| Evidence | `/evidence` | Receipts, contracts, scans, linked proof |
| Graveyard | `/graveyard` | Defeated feeders and expired relics; recovered spend |
| Rituals | `/rituals` | Due / overdue omens and reminder boards |
| Haunts | `/haunts` | Browser / import candidates awaiting judgment |
| Séance | `/seance` | Mail connect → scan → import candidates |
| The Dungeon | `/dungeon` | Intelligence center — rooms, alerts, rites |
| Rites board | `/dungeon/rites` | Human-gated agent proposals |
| Confessor | dock / `/confess` | Assistant (also header control) |
| Sanctum | `/sanctum` | Settings — profile, alerts, privacy, plan, integrations |
| Crossing | `/crossing` | First-run checklist (hides when complete) |
| Extension handoff | `/extension` | Auth handoff for the browser haunt extension |

Persistent chrome: theme · **Confess** · **Enter the Dungeon** (vitality) · **Quick Summon** · global search (**⌘K**).

Opening the Dungeon closes the Confessor dock and vice versa.

---

## What gets tracked

### Possession types (Quick Summon)

- **Feeder** — streaming, software, apps, cloud, fitness, news, other (cost, billing cycle, next ritual, last meaningful use).
- **Ward** — electronics, appliances, vehicle, furniture, other (provider, duration, serial/model).
- **License / Seal** — passport, driver’s license, work permit, visa, professional license, other.
- **Relic / Document** — insurance, contract, certificate, tax, other (usually attached as Evidence).

### Related objects

- **Rituals / Omens** — user-set or derived from expiry defaults; filters: today, week, overdue, money, compliance, safety, seat cleanup.
- **Curses** — not created as free-floating items; matched against owned objects on Curses.
- **Haunts** — suggested entries from browser extension or financial file imports (separate from Séance).

---

## First-run journey

```mermaid
flowchart LR
  enter[Enter_House]
  name[Name_the_House]
  summon[First_Summon]
  dungeonTour[Dungeon_Ghost_Tour]
  crossing[Crossing_checklist]

  enter --> name
  name --> summon
  summon --> dungeonTour
  dungeonTour --> crossing
```

| Stage | What happens |
|-------|----------------|
| **Enter** | Sign in (email/password or OAuth). Demo path can skip straight into the House. |
| **Name the House** | Display name / profile. |
| **Plan** | Free basic or paid; keep checkout optional for demos. |
| **First Summon** | Add one feeder or drop Evidence; Confessor can propose from “I just bought…”. |
| **Ghost tour** | A guide spirit highlights Quick Summon, Dungeon, and Confessor — scare, then point. |
| **Crossing** | Optional checklist: connect Séance, install haunt extension, add first object. |

---

## Day-to-day journey

1. **Open the House** — vitality pulse, drain trajectory, activity timeline, searchable table (All / Feeders / Wards / Licenses).
2. **Something moves** — a feeder feeds, a ward weakens, a curse appears; severity copy matches risk.
3. **Enter the Dungeon** — investigate in Feeding / Evidence / Graveyard rooms; read verdicts.
4. **Act** — approve a rite (exorcise / renew prep / claim prep), set or snooze a ritual, ask the Confessor.
5. **Graveyard payoff** — defeated creatures show money recovered.

---

## How entries are made

### 1. Quick Summon

**Open:** header Quick Summon, empty states, edit-from-sheet, Confessor “add possession”.

**Steps:** `type` → `subtype` → `popular` (when presets exist) → `form`.

Supports upload-from-create (OCR fills fields) and editing existing possessions.

### 2. Drag Evidence / OCR (House)

Drop files on the House overlay: drag → extract → review → create. Receipts/PDFs and financial imports (CSV / statements) become reviewable Evidence and haunt candidates.

### 3. Séance (mail)

Connect Gmail or Outlook → run a scan → review candidates → import (plan quotas apply). Auto-séance frequency is configurable in Sanctum for entitled plans.

### 4. Confessor

Conversational intake (e.g. “I just bought…”) proposes a possession; the user **confirms before save**. Can deep-link or nudge toward Séance, Evidence upload, or Quick Summon.

### 5. Browser haunts → Haunts inbox

Install/connect via `/extension`. Checkout or subscription-page detections land in **Haunts** for review. Extension may assist approved exorcisms.

### 6. Household intake (later)

Shared Houses may forward renewals/receipts to an intake address.

---

## The Dungeon (intelligence center)

**Open:** header **Enter the Dungeon** (shows vitality / blood). Closes Confessor when opened.

The Dungeon is **not** a themed dashboard. It is where the system **investigates** ownership and drain.

### Vitality / Blood

A single vital meter for the House, plus related vitals (e.g. average return on waste, drain share, active feeders). Blood metaphor measures health of ownership — low vitality means feeders are winning or wards are failing.

### Investigation rooms

#### Feeding Room

What is consuming money **and why**.

Example signal:

```text
MONTHLY DRAIN
🧛  $19.99
🕷  $12.99
👹  $9.99
🧟  $7.99
TOTAL DRAIN  $50.96 / month
```

Stronger than a pie chart:

> You’ve paid for this for 9 months without opening the service.

Statuses users understand at a glance:

- `FEEDING`
- `DORMANT BUT ALIVE`
- `MUTATION` (price grew)
- `RITUAL SOON`

#### Evidence Room

Object-centric investigation. Example:

```text
OBJECT
MacBook Pro 14"

EVIDENCE FOUND
- Purchase receipt
- Manufacturer warranty
- Extended care
- Serial number
- Repair record
- Current value estimate
```

Evidence is what lets the system decide which wards are real and which exorcisms are safe.

#### Graveyard

Defeated feeders and expired relics — not a boring “cancelled” list.

```text
DEFEATED
💀 Creative Cloud
Fed for 18 months
₦306,000 recovered
```

Emotional payoff: you see what you reclaimed.

### Alerts tab

Issue cards by severity / category / savings. Buckets include: haunts, safety (curses), savings (feeders), coverage (wards), policy, compliance, usage, other.

Per card (as available): open external link, dismiss, snooze, resolve, **Ask the Confessor / Ask agent**.

**Re-scan** refreshes intelligence.

### Rites board (human-gated Autopilot)

Proposed actions move: **Todo → Doing (approved) → Review → Done**.

Users **Approve**, **Reject**, or **Execute**. High-risk actions (execute exorcism, submit claim) stay gated — agents propose and prepare; only a human completes them.

**Agent inbox** can pause a run for a text or multiple-choice reply; answering resumes the session.

Typical rite types: prepare/execute exorcism (cancel), prepare renewal, prepare/submit claim, generate report.

**Autonomy (later Family/Org):** Suggest only · Prepare packets · Auto-run low risk.

```mermaid
flowchart TD
  pass[Intel_or_Rites_pass]
  cards[Alert_cards]
  propose[Rite_proposal]
  human[Human_review]
  approve[Approve]
  reject[Reject]
  execute[Execute_Exorcise]
  inbox[Agent_inbox_pause]

  pass --> cards
  pass --> propose
  cards --> human
  propose --> human
  human --> approve
  human --> reject
  human --> inbox
  inbox --> human
  approve --> execute
```

Example verdict copy:

> **VERDICT: SAFE TO EXORCISE**  
> Cancel before the next ritual to avoid the next charge.

---

## The Confessor (assistant)

**Open:** Confess control in the header (House also supports **⌘⇧I**). Opening the dock closes the Dungeon. The Dungeon may open an embedded agent sheet over the hub.

### Welcome / suggested intents

- I just bought something…
- What’s draining me this month?
- What rituals hit in the next 30 days?
- Which wards are weakening?
- What can I exorcise?
- House summary
- Pending curses (when relevant)

### What it can do

- Answer questions over House ownership data (respecting AI privacy toggles).
- Propose creates with **confirm-before-save**.
- Offer rituals (e.g. 1 / 3 / 7 days or custom).
- Help with exorcism flows (including extension-assisted cancel after approval).
- Navigate or hand off to Séance, Evidence upload, Quick Summon, wards, feeders, curses, rituals, Sanctum.
- Help execute **already approved** rites (or point back to the Dungeon).

Voice / streaming UX is supported in the dock. Sanctum can disable the Confessor or limit categories (feeders, wards, licenses, curses, dungeon signals).

### Investigation engine (product shape)

The Confessor is the conversational face of a broader investigation crew — not “just a chatbot.”

```mermaid
flowchart TD
  world[Users_House]
  receipts[Evidence_Receipts]
  mail[Seance_Mail]
  docs[Documents]
  crew[Agent_Crew]
  subInv[Feeder_Investigator]
  wardInv[Ward_Investigator]
  curseInv[Curse_Investigator]
  dungeon[The_Dungeon]
  verdict[Verdict]

  world --> receipts
  world --> mail
  world --> docs
  receipts --> crew
  mail --> crew
  docs --> crew
  crew --> subInv
  crew --> wardInv
  crew --> curseInv
  subInv --> dungeon
  wardInv --> dungeon
  curseInv --> dungeon
  dungeon --> verdict
```

Hooks make the world react (see Kiro appendix): new evidence → investigate; renewal mail → ritual omen; ward weakening → alert; recall hit → curse; price change → mutation.

---

## Workspaces and plans

Workspace shapes: **`personal` | `pro` | `family` | `org`**. Switcher lives in the sidebar footer (family/org can ship after personal MVP).

| Plan | Price | Workspace | Highlights |
|------|-------|-----------|------------|
| Basic | Free | personal | Manual Séance, low import quota |
| Pro | paid | pro | Auto Séance, document OCR, intake forward |
| Family | paid | family | Shared household, higher quotas |
| Organization | paid | org | Roles & seats, approval-gated ops |

---

## Sanctum (settings) and rituals

Sanctum sections: **Profile**, **Notifications**, **Security**, **Appearance**, **Integrations**, **Activity**, **Plan & Usage**.

Notable controls:

- Ritual defaults (days before: 1 / 3 / 7 / 14 / 30).
- AI Privacy — enable Confessor; per-category allowlists.
- Data export, retention cleanup, delete House data, delete account.
- Integrations — mail, auto-séance, curse scan time; autonomy for shared Houses.
- Plan & Usage — entitlements (manual/auto séance, import quota, document storage, OCR, web sources).
- Activity log of House events.

Rituals page supports list/board views, filters, snooze / done / open possession.

---

## Honest MVP gaps

1. Family/Org management can ship after personal House is solid.
2. Browser haunt extension may start as MVP (connect, detections, assisted exorcism) with vendor coverage growing over time.
3. Séance and Crossing checklist steps should not claim “done” without a real connect/install path.
4. Sound and creature animation must remain optional / muted by default for accessibility.
5. Investigation crew can begin as structured passes + Confessor tools before full multi-agent orchestration.

---

## Demo story spine (one strong example)

Use **one story**, not ten features. Target &lt; 3 minutes. Start already logged in. Show working product in the first 10–15 seconds.

### Scene 1 — The House looks quiet

User opens the House. Calm. Then **something moves** — a feeder is feeding.

### Scene 2 — Investigate

Enter the Dungeon → Feeding Room.

```text
UNKNOWN FEEDER DETECTED
Adobe Creative Cloud
₦XX,XXX / month
Active for 11 months
Last meaningful usage: …
Estimated lifetime spend: ₦XXX,XXX
```

### Scene 3 — Verdict

Evidence Room stitches receipt → feeder → renewal history → cancel path.

```text
VERDICT: SAFE TO EXORCISE
Cancel before <date> to avoid the next charge.
```

User approves the rite (or Confessor helps after approval).

### Scene 4 — Ward

Select a laptop.

```text
🛡️ WARD WEAKENING
Warranty expires in 18 days.
```

Explain remaining protection — clear next action.

### Scene 5 — Curse

```text
☠️ CURSE DETECTED
```

Exact owned object linked to a recall. Metaphor turns from cute to useful.

**Cut to Graveyard (optional beat):** defeated feeder + recovered spend.

**Kiro beat (required for judges):** brief cut to `/.kiro` — a spec, hook, or steering doc on screen. Name Specs, Steering, Hooks, MCP in the written Devpost description; add Kiro to Built With.

---

## AI capability requirements (build target)

The Confessor and Dungeon must feel intelligent, not decorative.

| Capability | Behavior |
|------------|----------|
| Context Q&A | Answer over House data with privacy levels |
| Confirm-before-save | Never silently write inventory from chat |
| Waste / overlap | Name dormant feeders and duplicate drain |
| Exorcise guidance | Verdict + human gate for high-risk execute |
| Ward / curse Q&A | Explain weakening wards and curse matches |
| Intake | “I just bought…” → structured proposal |
| Navigation | Deep-link into Dungeon rooms and Summon flows |
| Voice + streaming | Dock UX |
| Rites assist | Only after human approval for high-risk |

Suggested stack direction (implement fresh in this repo): Next.js app, LLM chat (e.g. Groq and/or OpenRouter), hybrid rule + LLM intents, streaming responses, Web Speech, app database + storage for Evidence, rate limits and prompt-injection guardrails. Secrets only via environment variables / `.env` (gitignored).

---

## Kiro appendix (make Kiro impossible to miss)

Judges should never hunt for proof of Kiro. Keep `/.kiro` at the **repo root** and **do not** gitignore it.

### Specs (suggested)

| Spec | Intent |
|------|--------|
| `possession-house` | House overview, possession types, Quick Summon |
| `dungeon-intel` | Rooms, vitality/blood, alert cards, re-scan |
| `confessor-agent` | Chat, tools, confirm-before-save, privacy |
| `exorcise-rites` | Human-gated board, approve/reject/execute |

### Steering

- Horror vocabulary is IA; never pumpkin-sprinkle meaningless chrome.
- Scare, then make the next action obvious.
- Confirm-before-save and human gates for high-risk rites.
- No secrets in source; public-repo hygiene.

### Hooks (world reacts)

| Trigger | Reaction |
|---------|----------|
| New Evidence uploaded | Investigate → attach to object / open case |
| Renewal / ritual approaching | Raise omen in Rituals + Feeding Room |
| Ward nearing expiry | `WARD WEAKENING` alert |
| Recall match found | Raise `CURSE` |
| Feeder price changed | Raise `MUTATION` |
| Exorcism completed | Move to Graveyard; credit recovered spend |

### MCP

Extend Kiro with MCP where it unlocks investigation or shipping velocity (e.g. browser verification of haunted UI flows, docs/search, design handoff). Document what MCP made possible that would have been hard otherwise.

### Submission hygiene

- Public GitHub + visible open-source license.
- Working app URL + judge login if needed.
- Demo video &lt; 3 minutes, public YouTube, no uncleared music/trademarks.
- Written “How we used Kiro” covering IDE/CLI/Web/Crew, specs, steering, hooks, MCP, powers, PBT if used.
- 30-second Devpost test: what it does, who it’s for, why it matters.

---

## One-liner

> Possession turns silent drain and exposure into a living House you can investigate — feeders, wards, curses, and evidence — then exorcise waste with a human still holding the final rite.
