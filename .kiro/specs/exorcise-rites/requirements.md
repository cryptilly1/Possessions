# Requirements: Exorcise and the Rites board

Agents propose and prepare. Only a human completes a high-risk rite.

## Requirements

### R1. Proposals
1. WHEN a feeder is `SAFE TO EXORCISE`, a ward is weakening, or a curse is active, THE SYSTEM SHALL propose a rite with a deterministic id.
2. THE SYSTEM SHALL NOT propose the same rite twice, however often the House is re-scanned.

### R2. The state machine
1. THE SYSTEM SHALL move a rite Todo, then Doing (approved), then Review, then Done, or to Rejected.
2. THE SYSTEM SHALL refuse any other jump.
3. THE SYSTEM SHALL NOT allow a rite to reach Done unless it was approved.
4. IF an agent question in the rite's inbox is unanswered, THEN THE SYSTEM SHALL NOT allow the rite to reach Done.

### R3. Human gates
1. THE SYSTEM SHALL NOT allow an agent to approve or complete a high-risk rite.
2. THE SYSTEM SHALL enforce R2 and R3.1 in the reducer, so no UI, route or agent tool can bypass it.
3. WHEN a human executes an exorcism, THE SYSTEM SHALL ask for confirmation first.

### R4. Agent inbox
1. WHEN an agent needs a decision while preparing a rite, THE SYSTEM SHALL pause the run and show the question with options or a text field.
2. WHEN the human answers, THE SYSTEM SHALL resume the run.

### R5. Payoff
1. WHEN an exorcism is executed, THE SYSTEM SHALL move the feeder to the Graveyard, set `recoveredMinor` to twelve months of its cost, log the event, and raise a visible success message.
2. THE SYSTEM SHALL update the drain, vitality and alerts immediately.

### R6. Prepared packet
1. WHEN a rite reaches Review, THE SYSTEM SHALL show the steps, the evidence attached, and the cancel link.
2. THE SYSTEM SHALL NOT cancel anything itself. It prepares, and the human acts.
