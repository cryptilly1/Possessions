# Design: death certificates

- **Data** (`lib/engine/certificate.ts`):
  - `deathCertificate(feeder)` builds a small, printable record. It validates against `certificateSchema`, a strict and clipped zod schema whose number pattern is `PSN-` plus 6 characters.
  - `encodeCertificate` and `decodeCertificate` turn it into URL-safe base64 of UTF-8 JSON and back. Nothing else from the House travels.
- **Tricks:** when a live exorcism returns, `ExorcistHost` writes the named tricks to `Feeder.exitTricks`.
- **Art** (`components/certificate/certificate-svg.tsx`):
  - One 1200 × 800 SVG: parchment, grain, border, skull corners, a wax seal with ring text, and a script signature.
  - It uses system serif fonts only, so the exported image looks the same as the screen.
- **Export:** `lib/certificate/export.ts` serialises the SVG, draws it on a 2× canvas, and saves a PNG.
- **Public page:** `/certificate?d=…` sits outside the app shell and is added to `PUBLIC_ROOTS` in `lib/auth/guard.ts`. Its metadata is `noindex`. The haunt layer and the first-visit approach are skipped there, and the approach is not used up by a visit to it.
- **Entry points:** the Graveyard card button, and the action on the "defeated" toast (`house-provider`).
