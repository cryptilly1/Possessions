# Design: The Séance, Haunts and the extension

## Why a classifier and not a model
Mail is private and untrusted. Rules on the server mean no third party sees it, and a hostile email cannot instruct anything: it is only ever matched against patterns, and the output is a handful of validated fields the user can banish. The demo mailbox includes an email that shouts instructions at whatever reads it, and a test proves it changes nothing.

## Classification (`lib/seance/classify.ts`)
Messages are tagged `receipt`, `renewal`, `trial`, `price_change`, or `cancelled`, then grouped by vendor. Recurrence needs evidence: regularly spaced receipts (reusing the statement analyser's interval logic), a renewal or trial notice, or a receipt that states a cycle. A single plain receipt is shown for review as a possible first payment, with medium confidence and no cycle. Order, shipping and booking notices are one-offs and are dropped. A forwarded receipt ("Fwd: Your receipt from X") takes its vendor from the subject, because the sender is the user's own address.

**Spoofing.** A display name is free text. Cancellations only count when they come from the same registrable domain as the vendor's bills (`senderDomain`). Without that, an email saying "Netflix: your subscription is cancelled" from a lookalike domain could hide a real subscription. This was found while writing the demo's hostile email.

**Amounts.** The parser refuses a number it cannot read in full. An early version read `$99999999999` as `$999` because it stopped at the first digits it could match; a believable wrong price is worse than none.

## Gmail (`lib/seance/gmail.ts`, `app/api/seance/*`)
- `start`: builds the consent URL with scope `gmail.readonly`, `access_type=online`, and a random `state` stored in an httpOnly cookie.
- `callback`: refuses a missing or mismatched `state` before any network call, exchanges the code, refuses a token without the expected scope, and puts the token in an httpOnly cookie capped under an hour. The token never appears in a URL or a response body.
- `scan`: searches for bill-shaped mail, fetches `format=full` with the fields it needs, reads the text of bill-like mail and up to 25 PDF receipts per mailbox (5 MB each) on the server, classifies in memory, and returns candidates. Body and PDF text is never stored or returned; only the derived facts are. Message ids from the response are validated before they are used in a URL. The test asserts every outbound request goes to Google.
- Errors: a 401 from Google means the token expired, so the cookie is cleared and the user is asked to connect again. A 403 means Google refused the request (for example the Gmail API is not enabled, or the scope was not granted). The cookie is kept and the response gives a plain reason. The token is never included in any error.
- `disconnect`: revokes at Google and clears the cookie. With a body `{id}` it forgets that mailbox only.
- Mailboxes: each connection is its own cookie `seance_acct_<id>` (path `/api/seance`, value `{email, token}`), at most 3. The address comes from Gmail's profile and is only a label. `GET /api/seance/accounts` lists `{id, email}` and never a token. `scan` reads each mailbox in turn, tags messages with their mailbox, counts a repeated receipt once, and reports a status per mailbox, so one expired mailbox does not lose the others.
- Body text: `fetchMailbox` asks for `format=full` with a `fields` list whose inline `body.data` covers text parts only. A plain-text part is preferred; HTML is reduced to text with scripts and markup removed. Parts over about 225 KB are skipped. The text is capped at 8,000 characters, lives in memory for the scan, and is never saved or sent.
- Amounts: the total comes from a "Total" line in the PDF, then in the preview, then in the body. `parseAmount` reads symbols (`$`, `€`, `£`, `₦`, `₹`, `US$`), codes before or after the number (`USD 20.00`, `20.00 EUR`), and European formats (`1.200,50`, and `€20,00`). A comma is read as a decimal only for euros, so `$1,23` is rejected rather than guessed.
- PDF receipts: for a bill with a PDF attachment, `fetchMailbox` downloads only the PDF by its attachment id (at most 25 per mailbox, 5 MB each, checked for the `%PDF-` header). `unpdf` reads its text on our server; the text is capped at 4,000 characters, lives in memory for the scan, and is never saved or sent. Its amount comes from the "Total" line when there is one. A failed PDF costs only itself; expired or refused tokens still stop the mailbox.
- Plans: receipts from one vendor are clustered by price (within 10%), so two plans become two finds with their own keys. Each find carries receipt numbers and dates. `ownedPlan` and `queuedPlan` (`lib/domain/known-vendor.ts`) decide whether a find is already held: same price and cycle, a matching order number or date, or a price-change notice. Returns `same` (with the reason), `possible` (no price in the mail, so not treated as held), `other_plan`, or `none`. Each find has a Details drawer (`components/seance/find-drawer.tsx`) showing the facts, the matching reason, and, for a plan already held, an "Add anyway as a separate plan" action.
- Saved results: the derived finds (no subject or snippet) are stored in `house.seance`, shown again when the page is reopened, and removed by "Clear saved results" or by disconnecting the last mailbox. They are not sent to the Confessor.

Routes read cookies from the plain `Request`, so they are testable without Next's request context, and they do not exist in demo mode.

## The extension (`extension/`)
Plain JavaScript with no build step. `detect.js` is a UMD module: Chrome loads it as-is and the unit tests import the same file. It works on a small bundle of facts, so the whole list of what the extension reads is one auditable function.

```
page --detect.js--> background queue (chrome.storage) --bridge.js on the House origin--> window.postMessage --> app
                                                                                                     |
                                                       ack (everything received) <-------------------+
```

`bridge.js` is registered dynamically on the one origin the user connected, after Chrome asks for that permission. The background worker answers `flush` and `ack` only for that origin. The app's `ExtensionBridge` accepts messages only when `event.source === window` and `event.origin === location.origin`, validates with Zod (a bare origin only, bounded numbers, at most 20 per message), handles them one at a time, and remembers vendors it has added this session. The serialisation fixed a real duplicate caused by two quick deliveries.

**"Connected" is not "observing".** The extension reports checkouts, not visits. `crossing.extensionConnected` records the connection; `crossing.webVisitsObserved`, which the usage engine reads, stays false until something really reports visits. Otherwise an installed extension would let the House call a web-only service unused on no evidence.

## Test strategy
- Unit: classifier (including spoofing and hostile text), amount parsing, Gmail module and all four routes with a simulated Google (forged state, scope check, cookie flags, token never echoed, only Google hosts contacted), detector, and the message protocol.
- Playwright against the app: the demo Séance, hostile email, quotas, bridge messages, forged-frame messages, duplicates.
- Playwright with the **real extension loaded in Chromium**: connect, detect the sample store, queue, deliver, acknowledge, ignore a cart, refuse to report the user's own House.
- Not covered: a real Google account (needs the owner's consent flow), and browsers other than Chromium.
