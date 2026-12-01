# Demo video script (2 minutes 50 seconds)

Kiroween, Costume Contest. One take per scene, cut together. The voice-over is written to be read at a calm pace, about 140 words a minute. Every beat answers one question a judge will ask: is it scary, is it easy, is it real, and could it only have been built this way with Kiro.

---

## Before you record

- [ ] **Build for production** so nothing says "Compiling": `npm run build && npm start`. Or record on the Vercel deploy.
- [ ] **Browser:** a normal Chrome window, not an automated one, at 1440 × 900, zoom 100%, with bookmarks and extension icons hidden. Turn OS reduce motion **off**. Sound **on**.
- [ ] **Fresh House:** sidebar → **Reset demo**. Then in the DevTools console run:
  ```js
  ["possession:approach", "possession:fright", "possession:sound"].forEach((k) => localStorage.removeItem(k)); sessionStorage.clear();
  ```
  The approach walk now plays on the next load. The fright level is Haunted, the default.
- [ ] **Pop-ups:** allow them for the site, because the Exorcist opens a tab.
- [ ] **Optional voice:** `GROQ_API_KEY` set, mic allowed, and the ear icon in the header turned on, if you want to say "Mirror, mirror" on camera. Otherwise type.
- [ ] **Optional Kiro beat:** the MCP server connected in Kiro with a fresh export (see `docs/MCP.md`).
- [ ] **Rehearse once** and check the timings. Open each page once beforehand so nothing loads slowly on camera.

---

## The script

| Time | On screen (what you do) | Voice-over |
|---|---|---|
| **0:00 – 0:15** | Black gate. Click **Enter, if you dare**. The 3D walk goes through the graveyard to the manor door, and bats pour out. | "Every month, things you forgot about feed on you. A trial that never ended. A warranty that ran out. A recall on something in your house. This is Possession." |
| **0:15 – 0:30** | **The House.** Hover the drain ($50.96) and the vitality vial. The banner reads "Safe to exorcise: Adobe Creative Cloud". | "Subscriptions are feeders. Warranties are wards. Recalls are curses. Every scary word means something real, and every headline comes with the next step." |
| **0:30 – 0:42** | Click **Enter the Dungeon**. A lantern descends and bats burst out. Open the **Feeding Room** on Adobe: "Safe to exorcise", with a cancel-before date. | "The Dungeon investigates. Adobe runs on my desktop, where the House can't see, so it asked me instead of guessing. Nine months unused. Two hundred and forty dollars a year." |
| **0:42 – 1:12** | **Rites** → **Practice on the sample store** → **Send the Exorcist**. A tab opens and the Exorcist walks the cancel flow. Red tags appear one by one: Disguised exit, Forced survey, Retention bait, False urgency, Confirmshaming, Pre-checked trap. It **stops** at "Are you sure?". Click **Approve the final click**. The confirmation number appears. | "Leaving is designed to be hard. So the Exorcist walks it for me. It names every trick on screen: the hidden exit, the guilt trip, the countdown, the box they ticked for me. And it stops. The last click is mine." |
| **1:12 – 1:28** | **Return to the House.** "The Exorcist returns" shows the number and the tricks. Click **Seal the exorcism**: the binding circle, the vortex, the coins. On the toast, click **Death certificate**. | "The proof comes home as evidence. I seal it. And it gets a death certificate I can share." |
| **1:28 – 1:46** | Open `/demo-store/checkout` in a new tab. **A Ward at the door** appears: free for 7 days, first charge on a date, $179.88 a year, leaving is 4 of 5. Click **Possess with protection**. Back in the House, the toast appears with a ritual set. | "Better still, catch it at the door. Before I pay, I see the real price, the day the trial bites, and how hard it will be to leave. One click brings it into the House with a reminder two days before the first charge." |
| **1:46 – 2:06** | Open **Curses**. The **jumpscare** hits. Its card reads "Your Toshiba Satellite laptop is cursed". Click **Prepare the claim** to open the packet (recall number, model, remedy, official notice). Enter **Replacement, 49.99** and click **Record what came back**. | "It does scare you, but only for real reasons. This laptop adapter is under a real government recall. Then it makes it easy: the claim packet is ready, and when the replacement arrives, the money counts." |
| **2:06 – 2:24** | Click the small oval **mirror**. The House blurs and the mirror rises. Say or type "Mirror, mirror, what can I exorcise?", then "How do I cancel Amazon Prime?". The answer comes from the Grimoire, with **Open the Grimoire**. | "And I can just ask the mirror. Its answers come from the same engine, so the numbers never drift. How to leave Amazon Prime comes from the Grimoire, an open atlas that only names tricks that are on the public record." |
| **2:24 – 2:44** | **Kiro.** Show `.kiro/steering`, `.kiro/specs` (11 specs) and `.kiro/hooks`. Then in Kiro's chat ask "what's draining my House?" and "how do I cancel Spotify?", answered through Possession's MCP server. Flash the test runner: 454 unit and 162 end-to-end tests. | "Built with Kiro. Steering kept the rules: a human makes every final click, and the model never invents a number. Hooks block secrets and run the tests. And Possession gives Kiro its own read-only tools through MCP." |
| **2:44 – 2:50** | End card: **POSSESSION**, "Scare me, then make it easy.", the repo URL, "MIT licensed". | "Scare me. Then make it easy. Possession is open source." |

---

## If something goes wrong on camera

| Problem | Fix |
|---|---|
| The approach does not play | Run the reset snippet. Check that the fright level is not Calm and OS reduce motion is off. Or use Sanctum → **Replay the approach**. |
| No jumpscare on Curses | It shows once per tab session and needs 2 minutes since the last unprompted scare. Open a new tab, or record it first. To get it on demand, use `/curses?scare=1` and click once. |
| The Exorcist tab is blocked | Allow pop-ups, then press **Send the Exorcist** again. |
| The Exorcist moves too fast | It pauses 1.5 s before each step in a normal browser, which is enough to read the tags. Slow it in the edit, not in the app. |
| Northwind is already in the House | **Reset demo**. Practice and the Ward both reuse an existing Northwind feeder. |
| The mic is not heard | Type the question. Voice needs `GROQ_API_KEY`, and the typed path is identical. |

## Claims to keep accurate in the narration

- The Exorcist is shown on the **sample store**. It also runs on real sites through the extension, but it has not been tested on a real vendor. Say "walks the cancel flow", not "cancels any subscription".
- Possession never submits a claim. It builds the packet, and you send it.
- The recall is real (CPSC #24122). The Toshiba laptop in the demo House is not.
- The Grimoire's real-vendor tricks come from public records (FTC, DOJ, New York AG). Adobe disputes the complaint. Don't call any company a criminal.
