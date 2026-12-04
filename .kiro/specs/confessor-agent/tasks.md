# Tasks: The Confessor

- [x] 1. Toolkit over the engine with formatted outputs and privacy gating (`lib/confessor/toolkit.ts`) _R1, R3_
- [x] 2. Proposal tools that validate and never write _R2_
- [x] 3. Deterministic Confessor: intents, purchase parsing, same tools (`canned.ts`) _R4_
- [x] 4. `/api/confess`: validation, size cap, rate limit, privacy master switch _R3, R4, R6_
- [x] 5. Provider order and `forwardOrFail` fallback _R4_
- [x] 6. System instructions with hard rules (`prompt.ts`) _R1, R6_
- [x] 7. Dock UI: streaming, intent chips, proposal cards, ritual offer, navigate buttons _R2, R5_
- [x] 8. Dungeon-embedded sheet that shares the conversation _R5_
- [x] 9. Speech input and opt-in spoken answers _R7_
- [x] 10. Sanctum AI privacy switches wired to the tools _R3_
- [x] 11. Live model verified by hand, repeat-answer and syntax-leak bugs fixed
- [x] 11a. A question is sent once (seeded questions fire once per prompt; the host drops a duplicate send); repeated text, cards and buttons in one answer are shown once _R4.4_
- [ ] 12. Evaluation set of questions with expected tool calls, run against the live model
- [ ] 13. Help execute an already approved rite from chat (currently navigates to the Rites board)
