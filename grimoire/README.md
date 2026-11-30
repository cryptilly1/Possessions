# The Grimoire

An open atlas of how to leave a subscription, vendor by vendor. One JSON file, [`atlas.json`](atlas.json), described by [`atlas.schema.json`](atlas.schema.json). MIT licensed, like the rest of Possession.

It is used in four places:

- the **Grimoire** page in the app (`/grimoire`)
- the **Ward at the door** on checkouts, which rates how hard leaving is before you pay
- the **live Exorcist** and the Rites board, as the way out when a feeder has no cancel page of its own
- the **Confessor** and the **MCP server**, through the read-only `cancel_guide` tool

## An entry

```json
{
  "id": "netflix",
  "name": "Netflix",
  "domains": ["netflix.com"],
  "cancelUrl": "https://www.netflix.com/cancelplan",
  "steps": ["Sign in and open netflix.com/cancelplan", "Press Finish Cancellation"],
  "difficulty": 1,
  "darkPatterns": []
}
```

| Field | Meaning |
|---|---|
| `difficulty` | 1 one click, 2 easy, 3 a few steps, 4 hard, 5 very hard (call or chat) |
| `darkPatterns` | `confirmshaming`, `retention_bait`, `false_urgency`, `prechecked`, `forced_survey`, `hidden_exit`, `pause_trap`, `roach_motel` |
| `sources` | Public records, for example a regulator's complaint |

## Rules for contributors

1. **Name a trick only if it is on the public record.** Link the record in `sources` and say what it is in `notes`, including when a claim is only an allegation. Difficulty and steps are your experience. Dark patterns are not.
2. **Write steps for a person.** Use the button labels the vendor actually shows.
3. **Cancel pages are `https://` only.** If there is no stable cancel page, use the account page and put the path in the steps.
4. **Pages change.** Put the month you checked in your pull request description.

After editing, run:

```bash
npm run grimoire:sync   # copies the atlas into the browser extension
npm test                # validates every entry
```
