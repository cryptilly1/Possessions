# Requirements: The Séance, the Haunts inbox and the browser extension

Three ways to find subscriptions you forgot, all ending in one review inbox. None of them adds anything to the House by itself.

## Requirements

### R1. Haunts are proposals
1. THE SYSTEM SHALL put every detection (mailbox, statement, extension) in the Haunts inbox, never directly in the House.
2. WHEN the user welcomes a haunt, THE SYSTEM SHALL open a pre-filled form and save only on confirmation.
3. THE SYSTEM SHALL NOT offer a vendor that is already a live possession or already waiting as a haunt.

### R2. The Séance (mailbox)
1. THE SYSTEM SHALL request read-only Gmail access, fetch only sender, subject, date and Gmail's short snippet for mail that looks like a bill, and never fetch message bodies.
2. THE SYSTEM SHALL classify by fixed rules on the server and SHALL NOT send mailbox content to any language model or third party.
3. THE SYSTEM SHALL NOT store mailbox content, and SHALL keep the access token only in an httpOnly cookie that lasts under an hour, with no refresh token.
4. THE SYSTEM SHALL protect the sign-in with an anti-forgery state and reject a mismatch without contacting Google.
5. THE SYSTEM SHALL let the user disconnect, which revokes the token at Google and deletes the cookie.
6. THE SYSTEM SHALL treat email text as untrusted data: trimmed, stripped of control characters, and incapable of instructing anything.
7. THE SYSTEM SHALL ignore one-off orders and shipping notices, marketing and newsletters. A single receipt with no other sign of recurrence SHALL be shown for review as a possible first payment, and SHALL NOT be saved without the user's confirmation.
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
