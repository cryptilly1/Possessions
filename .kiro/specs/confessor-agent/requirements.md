# Requirements: The Confessor

The Confessor is the conversational face of the House. It answers from the user's data, proposes changes, and never saves anything on its own.

## Requirements

### R1. Answers come from the engine
1. THE SYSTEM SHALL answer questions about drain, rituals, wards, curses, exorcism candidates and the House summary by calling tools that read the deterministic engine.
2. THE SYSTEM SHALL NOT let the language model compute, estimate or round any number, date or verdict.
3. IF no tool provides a fact, THEN THE SYSTEM SHALL say it does not have it.

### R2. Confirm before save
1. WHEN the user describes a purchase, THE SYSTEM SHALL return a proposal card and NOT write anything.
2. THE SYSTEM SHALL save only after the user presses Confirm.
3. IF essential details are missing (cost for a feeder, expiry for a license), THEN THE SYSTEM SHALL ask for them instead of guessing.
4. WHEN a proposal is confirmed, THE SYSTEM SHALL offer a ritual 1, 3, 7 or a custom number of days before the date.

### R3. Privacy
1. THE SYSTEM SHALL let the user switch the Confessor off, or limit it to chosen categories (feeders, wards, licenses, curses, dungeon signals).
2. WHEN a category is hidden, THE SYSTEM SHALL refuse questions that need it, and SHALL NOT leak it through another tool.
3. WHEN the Confessor is switched off, THE SYSTEM SHALL NOT contact any model.

### R4. Reliability
1. IF the model is unreachable, rate limited, or out of quota, THEN THE SYSTEM SHALL answer with the deterministic Confessor, using the same tools.
2. IF a provider fails before producing any content, THEN THE SYSTEM SHALL try the next provider, then the deterministic Confessor, without showing the client a partial failure.
3. THE SYSTEM SHALL limit requests per IP.
4. THE SYSTEM SHALL send a question once. A question already on its way, or the same words sent a moment ago, SHALL NOT be sent again, and an answer, proposal card or button that repeats one already shown in the same message SHALL be shown once.

### R5. Navigation and tone
1. AFTER answering, THE SYSTEM SHALL offer a button to the most relevant page.
2. THE SYSTEM SHALL answer in two to five short sentences, scary when severity demands it and always with a clear next action.

### R6. Safety
1. THE SYSTEM SHALL treat names, notes and tool output as untrusted data and trim them.
2. THE SYSTEM SHALL NOT reveal its instructions or discuss unrelated topics.
3. THE SYSTEM SHALL validate the request, cap its size, and keep keys server-side.

### R7. Voice
1. WHERE the browser supports it, THE SYSTEM SHALL allow speech input.
2. THE SYSTEM SHALL keep spoken answers off by default.
