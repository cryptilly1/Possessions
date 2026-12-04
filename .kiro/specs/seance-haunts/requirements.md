# Requirements: The Séance, the Haunts inbox and the browser extension

Three ways to find subscriptions you forgot, all ending in one review inbox. None of them adds anything to the House by itself.

## Requirements

### R1. Haunts are proposals
1. THE SYSTEM SHALL put every detection (mailbox, statement, extension) in the Haunts inbox, never directly in the House.
2. WHEN the user welcomes a haunt, THE SYSTEM SHALL open a pre-filled form and save only on confirmation.
2a. WHEN the user opens a haunt's details, THE SYSTEM SHALL show its facts (amount, cycle, detected date, source, and the plain facts kept for review) and the same choices to welcome or banish it, with nothing saved until the user chooses.
3. THE SYSTEM SHALL NOT offer a find that is already waiting as a haunt. A find that matches a plan the House already holds (same price and cycle, a receipt number or date on file, or a price-change notice) SHALL NOT be offered for selection, but the user MAY open its details and add it anyway as a separate plan, which then goes to Haunts for judgment like any other. One company MAY have several plans. A find at a different price SHALL be offered, with a note of what the House already holds. A find with no price in the mail SHALL NOT be treated as held: it SHALL be offered with a note that it may already be in the House.

### R2. The Séance (mailbox)
1. THE SYSTEM SHALL request read-only Gmail access, fetch only sender, subject, date, Gmail's short snippet and the text of the body for mail that looks like a bill. For such mail that carries a PDF, THE SYSTEM SHALL read that PDF's text (no other attachment and no image) for up to 25 PDFs of 5 MB or less per mailbox per scan. Body text and PDF text SHALL be read for amounts, cycles, dates and receipt numbers only.
2. THE SYSTEM SHALL classify by fixed rules on the server and SHALL NOT send mailbox content, body text or PDF text to any language model or third party. PDF text is read by a library running on our server.
3. THE SYSTEM SHALL NOT store mailbox content (no subject, snippet, sender line, body text or PDF text), and SHALL keep each access token only in an httpOnly cookie that lasts under an hour, with no refresh token. THE SYSTEM MAY save the derived result of a scan (vendor, price, cycle, dates, receipt numbers and the mailbox address it came from) with the user's House, so it survives leaving the page. The user SHALL be able to clear it, and disconnecting the last mailbox SHALL clear it.
4. THE SYSTEM SHALL protect the sign-in with an anti-forgery state and reject a mismatch without contacting Google.
5. THE SYSTEM SHALL let the user disconnect, which revokes the token at Google and deletes the cookie. THE SYSTEM SHALL let the user connect up to 3 mailboxes, each separate from the account used to sign in, scan them together, count the same receipt once, and disconnect each on its own. A 4th mailbox SHALL be refused with a plain explanation.
6. THE SYSTEM SHALL treat email text, body text and PDF text as untrusted data: trimmed, stripped of control characters, used only for amounts, cycles, dates and receipt numbers, and incapable of instructing anything. Body and PDF text SHALL NOT set a signal, a cancellation or a vendor name.
7. THE SYSTEM SHALL ignore one-off orders and shipping notices, marketing and newsletters. A single receipt with no other sign of recurrence SHALL be shown for review as a possible first payment, and SHALL NOT be saved without the user's confirmation. Receipts from one company at clearly different prices (more than 10% apart) SHALL be shown as separate plans.
8. IF a cancellation notice comes from a different domain than the vendor's bills, THEN THE SYSTEM SHALL ignore it, so a forged cancellation cannot hide a real subscription.
9. WHEN a service was cancelled after its last bill, THE SYSTEM SHALL NOT propose it.
10. THE SYSTEM SHALL tick the Séance step of the Crossing only after a real Gmail connection, never for the demo mailbox.

### R3. The demo mailbox
1. WHILE in demo mode, THE SYSTEM SHALL use a built-in mailbox, contact no mail provider, and say it is a demo.

### R4. The extension
1. THE SYSTEM SHALL treat a page as a haunt only when it looks like a checkout AND shows a recurring charge or a trial. A one-off cart SHALL be ignored.
2. THE SYSTEM SHALL send only the site name, the origin without path or query, and a price and cycle if one is shown. It SHALL NOT read card numbers, form entries, cookies or full page text.
3. THE SYSTEM SHALL NOT guess which plan a person chose when several prices are shown.
4. THE SYSTEM SHALL act on a page only when the user presses the button, unless the user turns on automatic detection and grants permission.
5. THE SYSTEM SHALL install its bridge only on the one address the user connected.
6. THE APP SHALL accept extension messages only from its own window and origin, validate each one, and refuse malformed or oversized input.
7. THE APP SHALL serialise deliveries, so a repeated delivery never creates a duplicate.
8. THE APP SHALL acknowledge everything it received, so the extension forgets what the House already handled or refused.
9. THE SYSTEM SHALL mark the extension connected only on a real message from it, and SHALL NOT treat a connected extension as watching the user's browsing.

### R5. Limits
1. THE SYSTEM SHALL enforce each plan's monthly import limit for mailbox and statement finds, and refuse a batch that would cross it as a whole.
