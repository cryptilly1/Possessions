# Requirements: the live Exorcist

The Exorcist walks a vendor's cancel flow for the person, in front of them. It names each dark pattern on screen, stops before the final click until the person approves it, and brings the vendor's confirmation home as Evidence.

## Requirements

### R1. Sending it
1. WHEN a person chooses Send the Exorcist for an active feeder, THE SYSTEM SHALL show where it will go, what it will and will not do, and what the Grimoire knows about that exit, before anything happens.
2. WHEN the person confirms, THE SYSTEM SHALL put the exorcise rite on the board if it is missing and approve it as a human action.
3. IF no cancel page is known for the feeder, THEN THE SYSTEM SHALL say so and SHALL NOT send it.
4. IF the browser extension is not connected, THEN THE SYSTEM SHALL only send it to the built-in sample store, and SHALL say plainly that a real vendor is out of reach.
5. IF the extension has no permission for the vendor's site, THEN THE SYSTEM SHALL ask the person to grant it from the extension, and SHALL NOT open the site until they do.

### R2. Walking the flow
1. THE SYSTEM SHALL take one visible step at a time, announcing each step before taking it.
2. THE SYSTEM SHALL only press controls that lead toward cancelling, answer an exit survey, or untick boxes that were ticked for the person.
3. THE SYSTEM SHALL NOT press a control that keeps the subscription, accepts an offer, or pauses it.
4. THE SYSTEM SHALL NOT type into fields or read payment details.
5. IF it cannot find the next step, THEN THE SYSTEM SHALL stop, say so, and keep watching for a confirmation while the person finishes by hand.
6. THE SYSTEM SHALL stop after a bounded number of steps or when the same step repeats.

### R3. Naming dark patterns
1. WHEN the page shows confirmshaming, retention bait, false urgency, a pre-checked trap, a forced survey, a disguised exit, or a pause offered in place of cancelling, THE SYSTEM SHALL mark the element and name the pattern with a plain explanation.
2. WHEN leaving took four or more steps, THE SYSTEM SHALL name it a roach motel and state the step count.

### R4. The final click
1. WHEN the next control would end the subscription, THE SYSTEM SHALL stop and ask the person to approve that exact click.
2. THE SYSTEM SHALL accept the approval only from a trusted user event, so a script on the vendor's page cannot approve it.

### R5. Coming home
1. WHEN the vendor confirms the cancellation, THE SYSTEM SHALL capture the confirmation excerpt, the confirmation number if shown, the page origin and path, the dark patterns named, and the steps taken.
2. THE SYSTEM SHALL save that record as Evidence on the feeder and move the rite to Review as an agent action.
3. THE SYSTEM SHALL let only the person seal the exorcism (Review to Done).
4. IF the vendor reports the membership as paused, THEN THE SYSTEM SHALL report it as paused, not cancelled.
5. THE SYSTEM SHALL NOT believe a "cancelled" result that lacks the person's approval or the vendor's own words.
6. THE SYSTEM SHALL validate and clip every field of a result before it reaches the House, and SHALL handle each result once.
