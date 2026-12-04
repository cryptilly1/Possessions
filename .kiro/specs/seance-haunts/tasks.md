# Tasks: The Séance, Haunts and the extension

- [x] 1. Haunts inbox with review-before-welcome _R1_
- [x] 2. Statement CSV analysis feeding Haunts (see cauldron-evidence)
- [x] 3. Rule-based mailbox classifier with spoofing and hostile-text tests _R2.2, R2.6 to R2.9_
- [x] 4. Demo mailbox, clearly labelled _R3_
- [x] 5. Gmail module and the four routes, tested against a simulated Google _R2.1 to R2.5_
- [x] 6. Séance page: what it reads, results, review, disconnect _R2, R5_
- [x] 7. Plan quotas enforced in the reducer for imports _R5_
- [x] 8. Detector, message protocol, and bridge with strict validation _R4.1 to R4.3, R4.6 to R4.9_
- [x] 9. Extension: manifest, service worker, bridge, popup, icons, optional all-sites mode _R4.4, R4.5_
- [x] 10. `/extension` page and a sample checkout to try it on
- [x] 11. Real extension loaded in Chromium and driven end to end
- [ ] 12. Verify the Gmail flow with a real Google account (needs the owner to consent)
  - Setup: Gmail API enabled in the Cloud project, redirect URI registered, the mailbox listed as a test user. The first attempt showed a 403 as "connection expired", which task 16 fixes.
- [ ] 13. Extension reports visits to watched services, then set `webVisitsObserved` (see dungeon-intel 9c)
- [ ] 14. Automatic mailbox scans for Pro (needs a safe way to hold a refresh token)
- [ ] 15. Firefox and Safari builds
- [x] 16. Scan errors report Google's real reason: 401 is "expired", 403 is "refused" with the reason shown
- [x] 17. Single receipts shown for review as possible first payments; order notices stay out; forwarded receipts take the vendor from the subject _R2.7_
