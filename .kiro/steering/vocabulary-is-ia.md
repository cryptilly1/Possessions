---
inclusion: always
---

# Horror vocabulary is the information architecture

Possession is not a Halloween skin on a tracker. The vocabulary explains financial and ownership behaviour that is otherwise boring.

| Reality | Term |
|---|---|
| Active subscription | Feeder / Parasite |
| Paying but unused | Dormant creature (`DORMANT BUT ALIVE`) |
| Price increase | Mutation (`THE CREATURE HAS GROWN`) |
| Upcoming renewal | Ritual |
| Warranty / coverage | Ward (`WARD WEAKENING`) |
| Safety recall | Hex (the page is Hexes, `/hexes`; data and API names keep `curse`) |
| Receipt, invoice, PDF | Evidence |
| Cancelled / recovered | Exorcised, in the Graveyard (the status value stays `defeated`) |
| Cancel a wasteful feeder | Exorcise |

## Rules

- Every themed word must map to a real concept in `docs/PRODUCT.md`. If it does not, do not add it.
- Never use a themed word where it would cost the user clarity. Nav items carry a plain-language `title`.
- Creatures are drawn from real lore (wraith, vampire, specter, banshee, poltergeist, revenant, shade) and chosen by what the subscription is. State shows in the eyes. No emoji as UI.
- Scare when severity demands it. Then make the next action obvious. A scary headline always ships with a button.
- Decorative motion must respect `prefers-reduced-motion`. Sound is off by default.
