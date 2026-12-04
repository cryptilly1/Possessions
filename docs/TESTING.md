# Possession: the manual test guide

Every feature, top to bottom, with the exact steps to see it and what you should see. Tick the boxes as you go.

- **Built** sections describe what is in the code today.
- **Planned** sections (Part 9) describe what is not built yet, and how it will be tested once it is.
- Where something does **not** work the way you might expect, it says so.

---

## Part 0. Before you start

### 0.1 Run it

```bash
npm install
cp .env.example .env.local      # nothing is required for demo mode
npm run dev                     # http://localhost:3000
```

Node 22 is recommended (it is what the project is developed on).

| Mode | Set in `.env.local` | What you get |
|---|---|---|
| Demo (judge) | `NEXT_PUBLIC_APP_MODE=judge`, or leave it unset | A seeded House in browser storage. No login. |
| Local | `NEXT_PUBLIC_APP_MODE=local` plus the Supabase variables | Real accounts, database and file storage. |
| One deploy for both | `NEXT_PUBLIC_APP_MODE=local` and `NEXT_PUBLIC_DEMO_DEFAULT=1` | Visitors land in the demo and can sign in from it. |

Restart `npm run dev` after changing `.env.local`.

**Keys that change what you can test:**
- `GROQ_API_KEY` is needed for the live Confessor model, for reading receipts with the vision model, and for **all voice features** (mic and "Mirror, mirror").
- Without the key, the Confessor answers with fixed, deterministic replies, and receipts are guessed from the file name only.

### 0.2 Use a normal browser, with sound on

- The scares are switched off in automated browsers (Playwright, or Chrome started with `--enable-automation`). Use your everyday Chrome, Arc or Brave.
- If you must use an automated browser, add `?haunt=1` to the URL.
- Turn your OS **Reduce motion** setting **off**. With it on, no scares, bats or animated effects play. That is deliberate.
- Audio starts only after your first click or key press on the page. Browsers block sound before that.

### 0.3 Reset between runs

| To reset | Do this |
|---|---|
| The demo House data | Sidebar → **Reset demo** |
| Everything that remembers you (first-visit scene, fright level, sound, once-per-session scares) | Paste the snippet below into the DevTools console, then reload |
| Only the once-per-session scares | Close the tab and open a new one (they use sessionStorage) |
| The 120-second gap between unrequested jumpscares | Reload the page (the gap is kept in memory) |

```js
["possession:fright", "possession:approach", "possession:login-walked", "possession:sound"].forEach((k) => localStorage.removeItem(k));
sessionStorage.clear();
location.reload();
```

### 0.4 The seeded demo House (what you should see on a fresh reset)

- **House:** "The Hollow House", plan **PRO**.
- **Active feeders:**
  - Adobe Creative Cloud, $19.99/mo. Unused for 9 months. Verdict: **SAFE TO EXORCISE**.
  - Netflix, $12.99/mo. It grew from $10.99 twenty days ago.
  - Spotify Premium, $9.99/mo. Renews in 5 days.
  - Calm, $7.99/mo.
- **Monthly drain:** $90.96 (Per year $1,091.52).
- **Graveyard:** Dropbox Plus, $143.88 a year recovered.
- **Wards:**
  - MacBook Pro 14" (AppleCare+), expires in **18 days**.
  - Toshiba Satellite laptop, expired.
- **Hex:** the Toshiba's AC adapter, matched to real CPSC recall **#24122**.
- **Haunts waiting:** Canva Pro checkout (from the extension) and Grammarly Premium (from the Séance).
- **Others:** Passport (expires in 52 days) and Car insurance policy (40 days).
- **Vitality:** about **54, THE HOUSE IS UNEASY**. Dates move daily, so read the number off the screen.

---

## Part 1. The first visit and the theme

### 1.1 The 3D approach (the walk up to the House)

Plays the **first time this browser opens the app**, then never again unless you replay it.

- [ ] Run the reset snippet (0.3), then open `http://localhost:3000`.
- [ ] You see a black night gate: **POSSESSION**, "Someone left the door open…", a button **Enter, if you dare**, "Best with sound on", and a note to install the extension (or try the Northwind card at the sample checkout). **Install it** skips the walk and opens `/extension`.
- [ ] The gate is alive while you wait:
  - ravens wheel over the graves, and bats circle the tower
  - two jack-o'-lanterns flicker on the ground outside the gate, and their light moves on the ground
  - a ghost drifts across the graveyard behind the bars. Hover it (pointer cursor) and click: it wails and fades, then comes back on a later pass
  - a large spider crosses the path inside the gate in short bursts. Click it and it bolts
  - a raven sits on the right gate post. Hover it (pointer cursor) and click: it caws and flies off over the graves. About 9 s later it flies back to its post
- [ ] **One gate everywhere:** sign out (or open `/login` signed out) and you meet the same gate as a first visit: title, **Sound on/off** sign, **Enter, if you dare**, "Best with sound on", and the extension note (**Install it** opens `/extension` in the demo House on Vercel; without a demo it downloads the extension). Top right is **Skip** (or **Back inside** after Step outside), as on the first visit.
- [ ] **iPhone, silent switch on:** tap the **Sound** sign at the gate. You hear the crow and then the wind, without turning on the mic. (iOS used to keep Web Audio muted on silent until the mic was used.)
- [ ] **Sound sign** (top left, "Sound on" / "Sound off"). It is the same switch as Sanctum's **All sound**. Turning it on also unlocks audio, starts the wind and plays a caw.
- [ ] Click **Enter, if you dare**. The camera walks through the gate, past the graveyard and up to the manor door, with footsteps, thunder and the door.
- [ ] At the door, bats pour out (12, or 18 at Terrifying) and you are inside the House.
- [ ] **Skip:** at the gate press **Esc** or **Skip** (top right). During the walk, any key or click skips it. Skipping gives no bats.
- [ ] **Replay:** Sanctum → **Appearance** → Welcome scene → **Replay the approach**. It starts straight into the walk, with no gate screen. It also works at Calm.
- [ ] **Step outside** (at the bottom of the sign-in card on `/login`). The walk plays in reverse: the camera backs out of the door, the door shuts, you back down the path, the gate shuts, and you are at the gate again. Any key or click skips straight to the gate. From there, **Enter, if you dare** walks you back in, and **Back inside** (top right, where Skip was) or **Esc** returns you at once.
- [ ] **No-WebGL fallback:** start Chrome with `--disable-gpu`. You get a painted 2D night scene instead (about 4.6 s: footsteps, thunder at about 2 s, door at about 3.7 s).
- [ ] **Never plays on:** `/login` (it has its own walk, see 1.2), `/demo-store/*` (the sample store looks like an ordinary website), at Calm, or with Reduce motion on.

### 1.2 The login foyer (local mode only)

- [ ] Set `NEXT_PUBLIC_APP_MODE=local`, restart, and open `/login` in a fresh browser profile.
- [ ] You see "Someone left the gate open…", **Enter, if you dare** and **Skip the walk**.
- [ ] Walk in. The sign-in card appears inside the foyer, with Email, Password, **Sign in**, **Create account**, **Send reset link** and **Continue with Google**.
- [ ] **Explore the demo House** (local mode only) opens the seeded House with no account.
- [ ] To see the walk again: `localStorage.removeItem("possession:login-walked")`.
- [ ] Walking in through login also marks the app approach as seen, so you don't get two walks.

### 1.3 Fright level, sound and motion

Sanctum (`/sanctum`) → **Appearance**:

- [ ] **Fright level**:
  - **Calm**: "No bats, no approach scene, no startles." Nothing ambient fires, and even forced jumpscares are blocked.
  - **Haunted** (the default): bats now and then, and the walk.
  - **Terrifying**: more bats, more often, every time a room opens. Shorter idle wait.
- [ ] **Scare me** fires a jumpscare right away.
- [ ] **Release the bats** fires a bat burst right away. Both buttons are disabled at Calm or with Reduce motion on.
- [ ] **All sound** On/Off. Off silences everything at once (wind, scares, mirror voice).
- [ ] **Wind**: Off, Low, Medium (the default), High. This is also the speaker icon in the header, a dropdown with the same four levels. It changes **only the wind**. Bats, whispers and scares are not affected; the fright level controls those. With All sound off, the header icon shows a crossed speaker and offers **Turn sound on**.
- [ ] **Motion**: shows "Reduced motion is on" when your OS asks for less motion.
- [ ] **Theme**: light/dark.
- [ ] Turn your OS Reduce motion on and reload. There are no bats, scares, burn or drag effects. Actions still work, just without animation.

### 1.4 Jumpscares (the WebGL face)

Every jumpscare goes: silence, a hit, a shader face lunges at you for about 1.6 s, then a card with the easy next step ("scare me, then make it easy"). **Esc** or a click ends it at any time. Unrequested jumpscares are at most one per 120 s.

| Jumpscare | How to trigger it | Notes |
|---|---|---|
| **On demand** | Open any page with `?scare=1` (e.g. `/house?scare=1`), then click once anywhere. About 1 s later: "Got you." | The click is needed for audio |
| **Scare me** | Sanctum → Appearance → **Scare me** | Ignores the 120 s gap |
| **Hex** | Open `/hexes` (the seed has an active hex). After 1.6 s: "Your Toshiba Satellite laptop is hexed." → **Show me the remedy** | Once per tab session. Needs 120 s since the last scare, or a reload |
| **Hex, your own item** | Quick Summon → **Ward** → **Electronics** → start from scratch. Name `Galaxy Note 7`, Brand `Samsung`, Model `Galaxy Note 7` → **Summon**. About 1.5 s later: "Your Galaxy Note 7 is hexed." → **See what to do**. See 4.5a | Needs the live CPSC feed. Offline, use Brand `Toshiba`, Model `PA1750-04`. Same 120 s gap applies |
| **The Dungeon, third time** | Visit `/dungeon` three times in one tab session. On the 3rd the lights go out: a lantern follows your cursor, a heartbeat, footsteps. Then "It followed you down." → **Face it** | Shortcut: `sessionStorage.setItem("possession:dungeon-count","2")`, then open `/dungeon` |
| **The mirror looks back** | Open the Confessor and type **who are you** (or "show yourself", "are you real"). After the answer: "You asked to see me." | Always fires |
| **The mirror, unasked** | After 3 or more answers in the Confessor, a 25% chance per answer: "The mirror looked back." | Once per tab session |
| **Bloody Mary** | In the Confessor, type **bloody mary bloody mary bloody mary** (in one message or across messages). "She heard you." | The message is not sent |
| **Idle** | Don't touch mouse or keyboard for **90 s** (45 s at Terrifying). A heartbeat fades in, a whisper plays, the screen darkens. Move within about 6 s and you get "Too slow." Stay still and the face comes: "You went quiet." | Not while typing in a field or with a dialog open. Once per tab session at Haunted |

### 1.5 Bats

- [ ] **Dungeon entry burst:** from `/house`, click **Enter the Dungeon** in the header. A swarm and a red flash appear: 14 bats, or 22 at Terrifying.
  - The first visit each tab session always bursts. After that it is 1 in 3, or every time at Terrifying.
  - It needs an in-app navigation, not typing the URL.
- [ ] **Ambient flock:** stay on any page. A small flock crosses every 50–95 s (25–50 s at Terrifying).
- [ ] **Approach exit:** bats pour out of the door at the end of the walk (1.1).
- [ ] **Forced:** Sanctum → **Release the bats**.

### 1.6 Presences (things that appear and watch)

| Presence | What it does | When |
|---|---|---|
| **Eyes** | Open at a screen edge and follow your cursor. Move close and they snap shut. | The first presence, 15–25 s after a page loads |
| **Hand** | Curls over the left or right edge, and pulls back if your cursor comes near. | Random, every 40–80 s (22–45 s at Terrifying) |
| **Face** | Leans in from the edge for about 1.6 s. | Random |
| **Walker** | A tall figure walks **behind** the cards for about 11 s, seen in the gaps, with footsteps. | Random |
| **Exorcist** | The detailed hooded figure with a fiery wand and sparks. | Only when you banish a feeder (2.1), or by command |

**Force them (dev server only).** In the DevTools console:

```js
__haunt("eyes"); __haunt("hand"); __haunt("face"); __haunt("walker"); __haunt("exorcist");
```

They don't appear at Calm or with Reduce motion on.

### 1.7 House moods (the House notices things)

| Mood | How to see it |
|---|---|
| **Tab call-back** | Switch to another tab. The title becomes "Come back…" and the icon becomes an eye. Come back after more than 4 s and, a beat later, the face appears with its sound on the same frame, holds for about a second and fades. It never shows before the sound is ready. At most twice per page load. |
| **Knocks** | Three knocks and a toast "Something knocks." → **Answer the door** (opens Rituals). It needs an **overdue** ritual. Check Rituals → Overdue. The seed usually has none, so this one may not fire on the demo House. |
| **Breath** | Rest the pointer on a button or link for 6.5 s. Someone breathes in your ear. At most once every 2 minutes. |
| **Footsteps** | Footsteps pass by every 2.5–4.5 minutes. |
| **Heading glitch** | Every 2–3.5 minutes a heading flashes "I SEE YOU", "GET OUT", "IT'S BEHIND YOU" or "STAY" for a blink. |
| **Weak House** | When vitality drops **below 40**, the page flickers every 11 s. To get there, add a few feeders and mark them unused ("I haven't touched it" in the Feeding Room) until the header number falls under 40. |
| **Blood moon** | On `/house`, watch the moon. About **80 s** after loading it turns blood red for about 15 s, then pales again (an 80 s cycle). |
| **Blood drips** | Severe alerts in the Dungeon's alert panel drip blood. |

Ambient moods skip while a dialog, the approach, a jumpscare or the Cauldron is open.

### 1.8 Themed chrome

- [ ] **Beckon:** when a pop-up's button takes you to another page (a scare's "Show me the remedy", the knock toast, a Rite card's link to the Graveyard, the Confessor's follow-ups), the page scrolls to the thing it meant (also when you are already on that page, e.g. the hex scare on Hexes), which pulses with a gold outline for about 3 s and a soft toll plays.
- [ ] The main panel sits 8 px from the top, right and bottom of the window. The sidebar has no panel of its own; it sits on the window background. The panel does not shift when the phone menu slides in.

- [ ] **Toasts** look like parchment with a mist puff. Icons: success = flame, info = ghost, warning = eye, error = skull.
- [ ] **⌘K palette** (Cmd+K or Ctrl+K, or the header **Search**):
  - It has a "Seek within the House" crest with two flames and the placeholder "Speak a name… a feeder, a ward, a room".
  - Groups with runes: Rites to perform, Rooms of the House, Possessions.
  - Mist at the bottom, and the hint "↑↓ to wander · ↵ to enter · esc to flee".
  - Type nonsense to see "Nothing here answers to that name."
- [ ] **Mini mirror:** a small gold mirror floats at the bottom centre. Clicking it makes the full mirror rise from it (Part 3).

---

## Part 2. Effects on actions

### 2.1 Banish and delete (with Undo)

- [ ] **Feeder:** on `/house`, click a feeder's trash icon (or drawer ⋯ → **Banish**) and confirm **Banish**. The hooded Exorcist rises at the edge, then the card **burns away** with embers, sparks and ash.
- [ ] **Ward, license or relic:** delete one. A pale hand grips the card, it shudders, dirt kicks up, and it is **dragged under**.
- [ ] A toast reads "{name} is gone. Changed your mind? It can still claw its way back." → **Undo** (7 s). The item, its rituals and its rites come back, and the row **claws its way back up**.

### 2.2 Exorcism completion

- [ ] Go to Dungeon → **Rites** (`/dungeon/rites`). On "Exorcise Adobe Creative Cloud":
  1. **Approve**
  2. **Prepare the packet**
  3. **Execute exorcism**
  4. Confirm with **Yes, exorcise it**
- [ ] A full-screen scene plays:
  - a binding circle with runes, and the creature thrashing inside
  - a vortex tears it apart and a white flash follows
  - "Adobe Creative Cloud is gone." and "+$239.88 a year, back in your hands"
  - falling coins
- [ ] It ends after about 5 s, or on click or Esc.
- [ ] The toast "Adobe Creative Cloud exorcised" appears. The drain drops to **$70.97**, and the Graveyard gains Adobe.

### 2.3 Alerts (Dungeon alerts panel)

- [ ] **Snooze 3d**: the alert yawns, greys out and sinks with "Zzz".
- [ ] **Resolve**: a green spirit flame rises.
- [ ] **Dismiss**: it is blown away in a puff of dust.
- [ ] **Re-scan** shows the toast "The Dungeon has looked again."

### 2.4 Lantern descent into the Dungeon

- [ ] Click **Enter the Dungeon** in the header. A lantern opens where you clicked, the page goes dark, and you descend.
- [ ] The same happens from the Feeders page **Investigate** link, and from drawer ⋯ → **Investigate**.
- [ ] Cmd- or middle-click opens a normal new tab with no effect.

---

## Part 3. The Confessor (the mirror)

### 3.1 Opening and closing

- [ ] The **mini mirror** is a small gilded oval with a crest, at the bottom centre. A soft dark pool behind it keeps it readable over anything that scrolls underneath, and now and then something pale stirs in the glass.
- [ ] Click it. The mirror rises out of it, and the House behind goes **soft and dim**. Click anywhere on the blurred House to close the mirror.
- [ ] Other ways to open it: the header **Confess** button, **Cmd+Shift+I** (Ctrl+Shift+I on Windows), ⌘K → **Ask the Confessor**, or drawer ⋯ → **Ask the Confessor**.
- [ ] Close it with **X**, **Esc** or Cmd+Shift+I. It sinks back into the miniature.
- [ ] Going into the Dungeon closes an open mirror. Reopen it there from the mini mirror.

### 3.2 Asking questions (works without any key)

| Ask | Expected (fixed reply mode, no key) |
|---|---|
| **What's draining me this month?** | "Your feeders drink $90.96…" with the per-feeder list and an **Open the Feeding Room** button |
| **What can I exorcise?** | Adobe: SAFE TO EXORCISE, saves $239.88 a year, with **Review the rites** and **Open the Feeding Room** |
| **Which wards are weakening?** | The MacBook warranty is weakening, with **Open Wards** |
| **What rituals hit in the next 30 days?** | The upcoming rituals |
| **Is anything I own hexed?** | The Toshiba adapter, recall #24122, with **Open Hexes** |
| **House summary** | A summary with an **Enter the Dungeon** button |

- [ ] **Pills under answers:** after an answer, round buttons suggest next steps. Examples:
  - after "What can I exorcise?": **Exorcise Adobe Creative Cloud →** and **Open the Feeding Room →**
  - after the drain answer: **Which feeder grew?**
  - a gold pill such as **I still use X** saves the answer immediately, with a toast
- [ ] The glass ripples as an answer starts.
- [ ] **Speak replies:** the speaker icon in the mirror's header reads answers aloud. It needs no key.
- [ ] **With `GROQ_API_KEY`:** answers come from the live model, so the wording varies. If the model fails or is rate limited, it falls back to the fixed replies.

### 3.3 "I just bought…" (confirm before save)

- [ ] Click the **I just bought something…** chip and finish the sentence: **I just bought a Dell XPS 13 for $1,299**.
- [ ] A card appears: "Proposed. Nothing saved yet." **Not now** discards it.
- [ ] **Confirm** saves it ("Summoned"). The card then offers a reminder 1, 3 or 7 days before, or a custom number of days.
- [ ] A subscription such as **I just subscribed to Hulu for 8.99 a month** proposes a feeder instead.

### 3.4 Voice: the mic (needs `GROQ_API_KEY`)

- [ ] Click the mic in the mirror and allow microphone access. The placeholder changes to "Speak. The mirror is listening…", then "The mirror deciphers your words…".
- [ ] Ask "What can I exorcise?". It stops on silence, transcribes, and sends.
- [ ] Without the key you get "Voice needs an AI key on the server."
- [ ] The page must be `localhost` or https.
- [ ] Record whether it works in Brave and Arc. The code has nothing browser-specific, so it should.

### 3.5 "Mirror, mirror" wake phrase (needs `GROQ_API_KEY`)

- [ ] Click the **ear** icon in the header to start listening. It is off on every new visit and the icon pulses with your voice.
- [ ] Say **"Mirror, mirror, what's draining me?"**. You hear a whisper, the mirror opens, and the question is asked.
- [ ] Say **"Mirror, mirror on the wall"** with nothing after it. The mirror opens and listens for **one** question:
  - The input shows a yellow **Listening…** bar, and the mic button turns into a **Stop** button.
  - Ask your question. It is answered, and then the mirror **stops listening**. To ask another by voice, click the mic (or say "Mirror, mirror" again).
  - Say nothing: after about 8 s it stops listening on its own, for privacy.
  - Nothing you say while it answers, or while it reads its answer aloud, is taken as a question.
  - The ear stays on throughout, ready for the next "Mirror, mirror". There are no periodic "still listening" reminders; the ear icon is the indicator.
- [ ] A sentence with one stray "mirror" does **not** wake it. It needs "mirror" twice, or "mirror … on the wall".
- [ ] Typing "mirror mirror what's due" in the box sends only "what's due".
- [ ] ⚠️ **"Mirror, mirror, open the Dungeon" does not navigate today.** It opens the mirror and asks the question. With the live model you may get a "dungeon →" button, but you still have to click it. In fixed-reply mode you get the help text. The nearest thing today is **"Mirror, mirror, house summary"**, then click **Enter the Dungeon**. Voice navigation is proposed (9.3).

### 3.6 AI privacy

- [ ] Sanctum → Security and privacy → **AI privacy**. Turn **Feeders** off and ask "What's draining me?". You get "That part of the House is closed to me…" with **Open Sanctum**.
- [ ] Turn **Enable the Confessor** off. Every question gets "The Confessor is switched off for this House…".

---

## Part 4. The core House

### 4.1 The House (`/house`)

- [ ] Vitality vial and score, with up to 3 reasons. The Drain card shows **$90.96** every month and a 12-month chart.
- [ ] The moon sits at the top right of the House page and scrolls away with it. Every 80 s it turns to a blood moon, and blood drips from it while it is red.
- [ ] Without the extension connected, a card after about 2 s says the Exorcist travels in a browser extension, with **Try the Northwind checkout** and **Install the extension**. Dismiss (×) hides it for good.
- [ ] The **Something moves** banner shows the top alert (e.g. "SAFE TO EXORCISE: Adobe Creative Cloud") with **Enter the Dungeon**.
- [ ] Possessions:
  - tabs All, Feeders, Wards, Licenses
  - **Search possessions**
  - **click anywhere on a row** to open its details
  - per-row edit and trash icons
  - exorcised feeders are not listed here; they are in the Graveyard
  - scroll down: the Possessions heading, search and tabs stay pinned under the header while the list moves under them (the Grimoire's search and filters stay pinned the same way)
- [ ] Recent movement (a card with a timeline) shows the hex match, the Netflix price rise, and the Dropbox exorcism.

### 4.2 The details drawer

- [ ] Click a row. A rounded drawer opens with a margin from the screen edges.
- [ ] Tabs: **Overview** (verdict, facts, "The way out"), **Evidence**, **Rituals & rites**, **History** (price history and movement).
- [ ] At the bottom: **3D jack-o'-lanterns**. Their mood follows the item:
  - "The lanterns scream." for hexed or dormant items
  - "The lanterns gutter. Something is coming due." when something is due soon
  - "The lanterns burn steady." otherwise
- [ ] The ⋯ menu has:
  - **Edit**
  - **Ask the Confessor**
  - **Investigate** (feeders)
  - **Send the Exorcist** (feeders, Part 5)
  - **Banish** or **Delete**
- [ ] **Send the Exorcist**, **Ask the Confessor** and **Prepare the claim** open on top of the drawer; the drawer stays open behind them. It closes only when an action exorcises, banishes or deletes the item.
- [ ] The lanterns sit straight on the drawer with no border or separate panel.
- [ ] Without the extension, "The way out" says to install it if you want the Exorcist to cancel for you.
- [ ] Check Toshiba: the Overview shows the hex with its hazard and remedy.
- [ ] **Evidence tab → Add evidence**: pick one or more photos or PDFs. The toast "Evidence filed" appears and each one is listed with its file name, and on the Evidence page linked to this item. If the House holds documents not linked to anything, **Or link one already in the House…** files one here. **Open** shows the file in a window inside the app: a PDF or photo is displayed, text is shown as plain text, anything else offers only a download. **Download** saves it, and PDFs and photos also have **Open in a new tab**. In the demo, files are kept in this browser and are still there after a reload. A record with no file says **No file kept**.

### 4.3 Quick Summon (header button)

- [ ] Choose **Feeder**, then a type, then optionally a popular preset. Fill Name, Cost, Billed and dates, then press **Summon**. You should see the toast "… summoned" and the drain goes up.
- [ ] Also try a Ward (Brand, **Model**, Provider, Serial, coverage dates), a License or Seal, and a Relic or Document.
- [ ] Edit an item (drawer ⋯ → Edit): **Save changes** shows the toast "… updated". Changing a feeder's price is recorded in its price history.

### 4.4 Feeders, Wards, Rituals, Graveyard

- [ ] **Feeders** (`/feeders`): cards with Drain, Lifetime consumed and Renewal ritual. Clicking a whole card opens details.
- [ ] **Wards** (`/wards`): the MacBook is weakening (18 days) and the Toshiba is broken. Licenses and documents are listed below. Clicking a whole card opens details.
- [ ] **Rituals** (`/rituals`):
  - Views: All, Today, This week, Overdue, Money, Safety, Compliance.
  - Snooze for 1 or 7 days, and **Done**.
- [ ] **Graveyard** (`/graveyard`): **Recovered so far** and **Money back from claims** side by side, then Dropbox Plus with $143.88 recovered.
- [ ] Behind it, a 3D graveyard: carved headstones (the front row carries your exorcised feeders, newest first, then sample epitaphs), grave candles, fog, and a sheet ghost with a hollow face drifting between the rows. Without WebGL (or in automated browsers without `?haunt`) the flat painted graveyard is shown instead.
- [ ] Rituals and Rites: the page title stays put and only the list (Rituals) or the columns (Rites, on wide screens) scroll. On phones the page scrolls normally.

### 4.4b Death certificates

- [ ] In **Graveyard** (`/graveyard`), press **Death certificate** on Dropbox Plus. A parchment certificate opens with:
  - "Certificate of Death", with "Dropbox Plus" in red
  - born and died dates
  - "25 months, $299.75" fed upon its host, and "$143.88 a year" returned to the living
  - cause of death "Starvation. Unused for 13 months."
  - an epitaph, a wax seal, "The Exorcist, officiating", and a number like PSN-XXXXXX
- [ ] **Download image** saves `death-certificate-dropbox-plus.png` (2400 × 1600).
- [ ] **Copy share link** gives `…/certificate?d=…`. **Share** appears where the browser supports it.
- [ ] Open the link in a **private window**:
  - The certificate shows with no House and no login, even in local mode.
  - There is no approach scene, and nothing is created in that browser.
  - The page has **Find your own feeders**. A broken link says "This certificate could not be read".
- [ ] Exorcise Adobe on the Rites board. The "exorcised" toast has a **Death certificate** button. The cause reads "Starvation. Unused for 9 months."
- [ ] Exorcise **Northwind** with the live Exorcist (Part 6), then open its certificate. It lists the tricks it tried on the way out, and the epitaph reads "It tried N tricks on the way out. None worked."
- [ ] A feeder that was still in use but grew in price gets "Greed. It grew from $X to $Y."
- [ ] The link holds only what is printed: no account, no other possessions, no confirmation numbers.

### 4.5 Hexes (`/hexes`)

- [ ] The Toshiba laptop shows "Hexed object detected", CPSC #24122, the hazard and "What to do:", with a link to cpsc.gov.
- [ ] The hex jumpscare (1.4) fires on the first visit each tab session.
- [ ] **Scan for recalls** checks the real CPSC API ("Scanning…") and needs internet. A ward needs a **Model** to be matched.
- [ ] **Ask the Confessor** on a hex opens the mirror with "Explain the recall on…".

### 4.5a Make your own hex

A hex needs a **Ward** with both a **Brand** and a **Model**. Only the Name is required to save a Ward, so a Ward without a model is saved but never matched.

- [ ] Press **Quick Summon** → **Ward** → **Electronics** → start from scratch. Enter Name `Galaxy Note 7`, Brand `Samsung`, Model `Galaxy Note 7`. Leave the dates alone (starts today, 12 months). Press **Summon**.
- [ ] The toast "Galaxy Note 7 summoned" appears. About 1.5 s later the hex scare fires: "Your Galaxy Note 7 is hexed." with **See what to do**.
- [ ] **See what to do** opens `/hexes` with that recall, its hazard, the remedy and a cpsc.gov link. There is **one** hex card for the device, even if CPSC later expanded the recall.
- [ ] Offline, or if the feed is slow: use Brand `Toshiba`, Model `PA1750-04`. The bundled recall (#24122) matches, and the toast on **Scan for recalls** says "(offline copy)".
- [ ] No scare, but the hex is on `/hexes`: you saw another scare in the last 120 s, the fright level is Calm, or Reduce motion is on. This is expected.
- [ ] A Ward with Brand `Samsung` and a made-up Model such as `XQ-9000` produces no hex. Both brand and model must appear in a real recall's text. (Avoid very short or generic models for this check: "Phone" can match "iPhone" in a real recall.)
- [ ] **Reset demo** in the sidebar removes your Ward and its hex.

### 4.5b Claims that pay out

- [ ] On `/hexes`, press **Prepare the claim** on the Toshiba recall. The **claim packet** opens:
  - recall CPSC #24122, notice, hazard and remedy
  - model PA1750-04, with serial number shown as **Missing**
  - "Before you send it": a receipt or photo of the label, with **Attach it** (opens the Cauldron)
  - the steps, and an **Official recall notice (cpsc.gov)** link
- [ ] **Copy the packet** puts plain text on the clipboard. **Download** saves `claim-toshiba-satellite-laptop.txt`.
- [ ] Type a case number such as `DYN-55102` and press **Mark as filed**. The badge says **filed** and the text reads "case DYN-55102. Waiting for them."
- [ ] Choose **Replacement**, enter **49.99**, keep "The remedy arrived. Lift the hex." ticked, and press **Record what came back**. Check that:
  - The toast "$49.99 came back" appears, with a soft sound.
  - The packet says "Paid out …: a replacement worth $49.99."
  - The hex is lifted, and vitality in the header goes up.
  - On the Rites board, "Prepare recall remedy…" is **Done** with "Paid out: $49.99 (replacement)".
- [ ] **Graveyard** shows a new card, **Money back from claims: $49.99** "from 1 claim", listed with its outcome, date and case. It is separate from "Recovered so far", which is spend avoided by exorcisms.
- [ ] **Warranty claim:** open the MacBook's details → ⋯ → **Prepare a claim**.
  - It is already filled from the House: serial C02ZX1ABCD12, AppleCare+, covered until, price paid $1,999.00, and both receipts. There is nothing missing.
  - Press **They said no**. It is recorded as **Denied**, the rite is rejected, and nothing is counted as money back. **Start a new claim** opens a fresh one.
- [ ] A ward with nothing filled in (Quick Summon a Ward with only a name and dates) lists every gap: receipt, serial, model and price, each with **Attach it** or **Add it**.
- [ ] Rites board: claim and coverage rites have **Open the claim packet**.
- [ ] Possession never submits a claim for you. You send the packet, and you record what came back.

### 4.6 Haunts (`/haunts`)

- [ ] Canva Pro checkout ("Browser haunt") and Grammarly Premium ("Séance") are waiting.
- [ ] **Welcome it** opens a review form, and it becomes a feeder. **Banish** dismisses it.
- [ ] Nothing enters the House without you welcoming it.

### 4.7 The Dungeon (`/dungeon`)

- [ ] The Dungeon is only reachable from the header **Enter the Dungeon** button, which shows the vitality number and a red severe-alert count. It is not in the sidebar.
- [ ] Rooms: **Feeding Room** (monthly and total drain, investigations per feeder), **Evidence Room** (what is found and what is missing), **Graveyard**.
- [ ] The Feeding Room asks about feeders it can't see: "Do you still use…?" with **I still use it** and **I haven't touched it**. Answering "haven't" can turn the verdict into SAFE TO EXORCISE.
- [ ] The alerts panel has a filter, **Snooze 3d**, **Resolve**, **Dismiss** and **Re-scan**, with the effects from 2.3.
- [ ] Deep link: `/dungeon?room=feeding#feeder_adobe`.

### 4.8 The Rites board (`/dungeon/rites`)

- [ ] Columns: Todo, Doing, Review, Done. "Human gate" badges mark high-risk rites.
- [ ] **Exorcism:** Approve → Prepare the packet. The packet shows the steps, evidence, and **Open the cancel page**. Then Execute exorcism → Yes, exorcise it (2.2).
- [ ] **Renewal or claim prep:** Prepare the packet asks a question in the "Agent inbox" (e.g. "Renew coverage / Prepare a claim / Just keep the packet ready"). Answer it to continue.
- [ ] **Reject**, then **Reconsider**.
- [ ] An agent can never approve or finish a high-risk rite. Only your clicks can.

### 4.9 The Cauldron (reading receipts)

- [ ] Drag any receipt image or PDF onto any page, or use Evidence → **Read a document**.
  - Accepted: PNG, JPG, WebP, GIF, PDF, up to 3.5 MB.
- [ ] The app becomes an underground dungeon. The Exorcist stirs the cauldron while the document is read, details rise as gems, and a prefilled form appears ("What is this?").
- [ ] **With `GROQ_API_KEY`:** real reading by the vision model. PDFs are read as text, and scanned PDFs are not supported.
- [ ] **Without the key:** it guesses from the **file name** only and says so ("Offline reader…"). Name a file `netflix-receipt-12.99.png` to see it guess.
- [ ] Save it. The file is attached as evidence on the possession.

### 4.10 Evidence (`/evidence`) and statement import

- [ ] Evidence lists all the files. **Remove** asks for confirmation first.
- [ ] **Statement import:** **Choose a CSV**. It is read in your browser only. Repeating charges become haunts. Try this file:

```csv
Date,Description,Amount
2025-01-05,HULU.COM,-7.99
2025-02-05,HULU.COM,-7.99
2025-03-05,HULU.COM,-7.99
2025-03-09,GROCERY MART,-54.10
```

Expected: one haunt for Hulu (monthly, $7.99). The grocery charge is ignored.

### 4.11 Séance (`/seance`)

- [ ] **Demo:** **Open the demo mailbox**. It finds subscriptions in a built-in mailbox, and they become haunts.
- [ ] **Local mode with Gmail:**
  1. In Google Cloud, add `http://localhost:3000/api/seance/google/callback` to the OAuth client.
  2. Add your Gmail address as a **Test user**. The read-only Gmail scope is restricted, so only test users can connect.
  3. Connect, then press **Scan my mailbox**.
- [ ] Only sender, subject, date and Gmail's short preview are read. Nothing is stored, and no AI model sees your email.

### 4.12 ⌘K palette

- [ ] Cmd+K. Type "net" and press Enter: the Netflix drawer opens.
- [ ] Type "wards": the Wards page opens.
- [ ] Actions: Quick Summon, upload evidence (opens the file picker), Ask the Confessor.

### 4.13 Sanctum (`/sanctum`)

- [ ] **Profile:** House name and currency.
- [ ] **Plan:** Basic, Pro or Family. Limits are enforced, e.g. Basic keeps 15 documents and 10 imports a month, with no receipt reading. No payment is taken.
- [ ] **Notifications:** ritual default days.
- [ ] **Security and privacy:** AI privacy (3.6), **Export** (a JSON file for the MCP server), **Delete data**, and **Delete account** (local mode only).
- [ ] **Appearance:** 1.3.
- [ ] **Account:** in local mode, New password and Sign out everywhere.

### 4.14 Crossing and the ghost tour

- [ ] **Crossing** (`/crossing`) is the onboarding checklist. "Connect a Séance" and "Install the haunt extension" only tick with a real connection.
- [ ] The **name your House** dialog and the **ghost tour** appear for a brand-new local account. The tour points at Confess, the Dungeon and Quick Summon.

---

## Part 5. Pre-purchase protection ("A Ward at the door")

### 5.1 Without the extension (anyone can do this)

- [ ] Open `/house`, then open `http://localhost:3000/demo-store/checkout` in a **new tab**. There is also a link on `/extension`: **Try it on the sample checkout**.
- [ ] The Northwind Streaming checkout has a yellow banner: "Sample store… nothing is ever charged".
- [ ] After about 1 s a panel appears top right, **A WARD AT THE DOOR**:
  - "Northwind Streaming wants $14.99 every month."
  - "Free for 7 days. The first charge of $14.99 lands on (date) unless you leave before."
  - "$14.99 every month is $179.88 a year."
  - "It renews by itself until you cancel."
  - "Leaving is hard here (4 of 5). The Grimoire knows 7 tricks on the way out."
  - A 4-of-5 meter and red tags: Disguised exit, Forced survey, Retention bait, False urgency, Confirmshaming, Pre-checked trap, Pause instead of cancel.
- [ ] The checkout itself still works: **Start Membership** shows "Nothing was submitted and nothing was charged."
- [ ] Click **Possess with protection**. It shows "Possessed with protection…".
- [ ] Back in the House tab you get the toast "Northwind Streaming possessed with protection", with **See it**. Check that:
  - [ ] Northwind is a feeder at $14.99/month, with its trial end date and next renewal.
  - [ ] Its drawer shows the 5 cancel steps under "The way out", and notes "The Grimoire rates leaving 4 of 5."
  - [ ] Rituals has "Decide on Northwind Streaming before the trial turns into a charge", **two days before** the trial ends.
- [ ] Reload the checkout and press it again. You get "already in your House", with no duplicate.
- [ ] **Not now** closes the panel.

### 5.2 With the extension

- [ ] Install it (Part 7.1) and connect it to `http://localhost:3000`.
- [ ] Open `/demo-store/checkout` and click the extension icon → **Haunt this page**. The same Ward panel appears, injected by the extension.
- [ ] **Possess with protection** reaches the House without a separate haunt to review.
- [ ] With **Automatic detection** on, the panel appears on real subscription checkouts by itself.

---

## Part 6. The live Exorcist (cancels for you, you click last)

### 6.1 Without the extension (practice on the sample store)

- [ ] Go to `/dungeon/rites`. At the top, find "The live Exorcist" and press **Practice on the sample store**. It is also on `/extension`.
- [ ] A dialog asks "Send the Exorcist after Northwind Streaming?". It explains what it will and won't do, and shows "The Grimoire rates this exit 4 of 5" with the known tricks.
- [ ] Press **Send the Exorcist**. A new tab opens on the Northwind account page. Allow pop-ups if your browser asks.
- [ ] Watch the **THE EXORCIST** panel (bottom right) as it walks the flow:
  1. It finds the tiny grey **Cancel membership** link and names it **Disguised exit**.
  2. It names the **Forced survey** and answers "I don't use it enough".
  3. On "A gift, because we'll miss you" it names **Retention bait** (Stay for 50% off), **False urgency** (the countdown) and **Confirmshaming** ("No thanks, I prefer paying full price"), and declines.
  4. On "Need a break instead?" it names **Pause instead of cancel** and the **Pre-checked trap**, unticks the box, then presses Continue to cancel.
  5. On "Are you sure?" it **stops**. "The last click" is outlined, with **Approve the final click** and **Stop**.
- [ ] Each step is announced first, outlined in gold ("Next"), and logged in the panel.
- [ ] Wait as long as you like. It never clicks the final button by itself.
- [ ] Press **Approve the final click**. The page says "Your membership has been cancelled." with a confirmation number like **NW-4821QK**. The panel adds **Roach motel** ("One click to join. 7 steps to leave.").
- [ ] **Return to the House** closes the tab. The House shows **The Exorcist returns**:
  - the confirmation number
  - the vendor's own words
  - every trick named with a plain explanation
  - "7 steps. You approved the final click at (time). Saved as cancellation-NW-….txt"
- [ ] The feeder's Evidence tab has **Cancellation confirmed: Northwind Streaming (NW-…)**, and History logs the dark patterns.
- [ ] **Seal the exorcism** plays the exorcism scene (2.2) and moves Northwind to the Graveyard. **Later** leaves the rite in Review.
- [ ] **Stop** at the final step gives "You stopped before the final click. Nothing was cancelled."
- [ ] **A real vendor without the extension:** open Adobe's drawer → ⋯ → **Send the Exorcist**. It shows "The Exorcist travels in the Possession browser extension…" and the send button is disabled. Nothing is approved.

### 6.2 With the extension

- [ ] Install and connect it (7.1). Use **Practice on the sample store** again. This time the **extension** opens the tab and injects the Exorcist.
- [ ] For a real vendor (e.g. a feeder whose cancel page you know), choose **Send the Exorcist**. The first time, the toast says "Click the Possession icon… let the Exorcist into (site)".
- [ ] The extension icon shows **!**. Open it and press **Let it in**, and Chrome asks for that one site. Then the walk starts.
- [ ] On a real site it may get stuck. If so it says "I can't see the way forward here…" and keeps watching while you finish by hand. If the vendor says "paused", it is reported as paused, not cancelled.

---

## Part 6b. The Grimoire (how to cancel, vendor by vendor)

- [ ] Sidebar → Investigate → **Grimoire** (`/grimoire`). It lists 29 vendors, each with a 1 to 5 leaving meter, the steps, and a link to the cancel page.
- [ ] **Adobe Creative Cloud** shows "In your House", 4 of 5 (hard), and the tags Retention bait and Roach motel. Under "On the record" there is an **ftc.gov** link.
  - Amazon Prime and SiriusXM also cite public records.
  - Every other vendor has no trick tags. A real company is only accused of a trick with a public record to point to.
- [ ] Search "hbo". Only **Max** remains, matched on its alias.
- [ ] **In my House** filter: Netflix, Spotify, Calm and Adobe. Hulu is not shown.
- [ ] **Send the Exorcist** on an entry you own opens the same dispatch dialog as Part 6.
- [ ] Open Netflix's details in the House. "The way out" now shows "The Grimoire rates leaving 1 of 5 (one click)" and the steps, even though Netflix has no steps of its own. Rites packets use the same fallback.
- [ ] **Confessor:** ask **How do I cancel Hulu?**.
  - You get "Leaving Hulu: 2 of 5 (easy)." with numbered steps and an **Open the Grimoire** button.
  - Ask **How do I cancel Adobe?**. It adds that Adobe lives in your House and the Exorcist can walk it.
- [ ] **MCP:** after an export (8.3), ask Kiro "how do I cancel Spotify?". It answers through the read-only `cancel_guide` tool.
- [ ] **The file itself:** `grimoire/atlas.json`, its schema `grimoire/atlas.schema.json`, and the contribution rules in `grimoire/README.md`.
  - `npm test` fails if an entry is invalid, if a real vendor gets a trick without a source, or if the extension's copy drifts.
  - After editing, run `npm run grimoire:sync`.

---

## Part 7. The browser extension

### 7.1 Install and connect

- [ ] Open Chrome, Edge, Brave or Arc and go to `chrome://extensions`. Turn on **Developer mode**, choose **Load unpacked**, and pick the `extension/` folder.
- [ ] Or use the zip: `/extension` → **Download the extension** (served from the app, also on the Vercel deploy). `npm run extension:zip` rebuilds it into `dist/` and `public/`. Unzip it and load that folder.
- [ ] The toolbar icon is the keyhole with an eye (no pentagram). After updating the folder, press the reload arrow on the extension's card in `chrome://extensions`.
- [ ] **Built-in Houses connect themselves:** the extension knows `https://possession-five.vercel.app` and `http://localhost:3000` (Chrome's install prompt says it can read and change data on those two sites, and nothing else). With nothing connected yet, open either one and it connects on its own: `/extension` says "The extension has connected to this House" and the install card on the House page no longer shows.
- [ ] **Installed but connected elsewhere:** connected to localhost, open the Vercel House. The install card stays hidden, and `/extension` says the extension is installed here but delivers to the other address.
- [ ] Until a House is connected, the popup opens with **Connect your House first**.
- [ ] **One-click connect** (any other address): open your House in a tab, open the extension on that tab. It shows "This tab is a Possession House: <address>" and **Connect this House**. Press it and allow the address; the House tab reloads.
- [ ] **Or type it:** `/extension` shows the House's address with **Copy**. Paste it in the extension and press **Connect**. A bare name such as `possession.vercel.app` is taken as https.
- [ ] `/extension` should now say "The extension has connected to this House."

### 7.2 Catching checkouts

- [ ] **Automatic detection** is a switch (Off/On). Turn it on and allow Chrome's prompt: it stays on even if Chrome closed the popup while asking. Reopen the popup to confirm. Taking the permission back in Chrome's settings turns it off.

- [ ] On `/demo-store/checkout`, press **Haunt this page**. You get "Queued: Northwind Streaming, $14.99 monthly", and the Ward panel appears (5.2).
- [ ] Open the House: the haunt "Northwind Streaming checkout" is on `/haunts`, and the extension's badge count clears.
- [ ] On a real subscription page that does not look like a checkout (a plan page, a Stripe-framed form, an unusual address), **Haunt this page** still queues it, since you said so. If no price could be read: "No price was readable here; add it when you review it."
- [ ] Automatic detection (every page) stays strict: a one-off shopping cart or a pricing page is not reported.
- [ ] Pressing it on your own House pages gives "This is your House…".
- [ ] **No extension?** `/extension` → **Simulate a detection**. It is labelled as simulated and is not a connection.

---

## Part 8. Developer and judge checks

### 8.1 Local accounts (Supabase)

- [ ] Run `supabase/migrations/0001_init.sql` in Supabase, set the variables, then run `npm run verify:supabase`. It proves each user only sees their own House, and that the file bucket is private.
- [ ] Sign up, sign out, and sign in with Google. Signed-out API calls return 401.

### 8.2 One deploy for judges and real users

- [ ] Set `NEXT_PUBLIC_APP_MODE=local` and `NEXT_PUBLIC_DEMO_DEFAULT=1`. A signed-out visitor lands in the demo House.
- [ ] The header **Sign in**, or the sidebar **Sign in with your own account**, ends the demo visit and takes you to the House reception (`/login`, the 3D foyer with the sign-in card). Signing in moves you into your own House; **Explore the demo House** there brings you back.
- [ ] Opening `/login` ends the demo.

### 8.3 MCP server (for Kiro)

- [ ] Sanctum → **Export**. Save the file, e.g. as `possession-export.json`.
- [ ] Run `npm run mcp -- path/to/possession-export.json`.
- [ ] Add it to `.kiro/settings/mcp.json` (see `docs/MCP.md`). In Kiro, ask "what's draining my House?".
  - Read-only tools: house_summary, monthly_drain, exorcise_candidates, upcoming_rituals, weakening_wards, curses, find_possession.
  - A category switched off in Sanctum comes back as blocked.

### 8.4 Automated tests

```bash
npm test                              # 454 unit tests
npm run typecheck && npm run lint
E2E_PORT=3100 npx playwright test     # end-to-end, demo mode, fixed AI replies
```

- Playwright builds into `.next-e2e`, so it doesn't disturb your dev server.
- The scares are off under Playwright by design.

### 8.4b Accessibility and phone layouts

- [ ] `E2E_PORT=3100 npx playwright test a11y` runs axe (WCAG 2.1 A and AA) on every page, and on the open drawer, palette, mirror and claim packet. It must report nothing.
  - The sample store's faint cancel links are deliberate dark patterns. They are marked `data-dark-pattern` and left out of the check.
- [ ] By keyboard: press Tab once on any page and **Skip to the page** appears. Press Enter and focus moves to the content. Ctrl+Shift+I opens the mirror and Esc closes it.
- [ ] `E2E_PORT=3100 npx playwright test responsive` checks that no page scrolls sideways on a 375 px phone or an 820 px tablet.
- [ ] **By eye on a phone:**
  - The moon keeps to the corner.
  - The header fits, with Quick Summon as an icon.
  - The drawer's tabs scroll sideways.
  - The Ward at the door and the Exorcist panel become sheets at the bottom of the screen.
  - Graveyard cards wrap.
- [ ] Do a screen reader pass (VoiceOver: Cmd+F5) on the House, the drawer and the mirror. This is still a manual check.

### 8.5 Kiro artifacts

- [ ] `.kiro/specs/` has 11 specs, `.kiro/steering/` has 3 documents, and `.kiro/hooks/` has 5 hooks.
- [ ] Try the secret-blocking hook: ask Kiro to write a fake key into a source file. It is blocked.

---

## Part 9. Planned (not built yet)

These are next, in this order. The steps are how each will be tested once built. Until then they will not work.

### 9.1 Quality and release

- [ ] Optional CI that runs typecheck, lint and tests on every push.
- [ ] Vercel deploy checks:
  - the demo loads with no login
  - the Confessor answers
  - the sample store works
  - Google sign-in returns to the Vercel domain
- [ ] A spending cap on the Groq key, recording the video from `docs/DEMO_SCRIPT.md`, pasting `docs/DEVPOST.md` into Devpost, and making the repo public with the MIT license.

### 9.2 Polish already noted

- [ ] The house front looks too dark from the gate during the walk.
- [ ] The title overlaps the house at the start of the walk.

### 9.3 Proposed: voice navigation ("Mirror, mirror, open the Dungeon")

Not built, and not in the five planned features. It is listed because you asked about it. If you want it:

- [ ] "Mirror, mirror, open the Dungeon" (or "take me to Wards", "show my rituals") would go there directly, with the lantern descent for the Dungeon.
- [ ] Only pages would be opened this way. Nothing would be saved or cancelled by voice.
