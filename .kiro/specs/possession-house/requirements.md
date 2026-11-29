# Requirements: The House and Quick Summon

The House is the overview of everything a person owns and pays for. Quick Summon is how things enter it.

## Glossary
- **Possession**: a feeder (subscription), ward (warranty), license (ID or permit) or relic (document).
- **Drain**: the monthly total of active feeders, normalised from weekly, quarterly and yearly billing.
- **Vitality**: a 0 to 100 score for the health of the House.

## Requirements

### R1. Overview
**User story:** As a user, I want one place that shows what I own and what it costs, so I can see what needs attention.

1. WHEN the House opens, THE SYSTEM SHALL show vitality, monthly drain, yearly drain and lifetime consumed.
2. WHEN feeders exist, THE SYSTEM SHALL show a 12-month drain trajectory that honours start dates, price changes and exorcised feeders.
3. WHEN any alert is active, THE SYSTEM SHALL show the most severe one with a button into the Dungeon.
4. WHEN nothing needs attention, THE SYSTEM SHALL say the House is quiet.

### R2. Possessions list
1. THE SYSTEM SHALL list all possessions with tabs for All, Feeders, Wards and Licenses.
2. WHEN the user types in search, THE SYSTEM SHALL filter by name, brand, model, serial, type and kind.
3. WHEN a possession is deleted, THE SYSTEM SHALL ask for confirmation and remove its dependent rituals, curses and rites.
4. IF the House has no possessions, THEN THE SYSTEM SHALL show an empty state that offers Quick Summon.

### R3. Quick Summon
1. THE SYSTEM SHALL guide creation through type, subtype, popular presets (when any exist) and a form.
2. WHEN a field is invalid, THE SYSTEM SHALL explain the problem next to the field in plain words.
3. WHEN an existing possession is edited, THE SYSTEM SHALL open the form pre-filled.
4. WHEN a feeder's price is edited upward, THE SYSTEM SHALL record the old and new price as history so a mutation can be detected.
5. THE SYSTEM SHALL offer "Read a receipt instead", which opens the Cauldron Rite file picker.

### R4. Numbers are exact
1. THE SYSTEM SHALL store money as integer minor units and never as floating point.
2. THE SYSTEM SHALL count days until a date as UTC calendar days, so "expires in 18 days" never changes within a day.

### R5. Two run modes
1. WHILE in judge mode, THE SYSTEM SHALL use a seeded House kept in browser storage, with a Reset demo control.
2. WHILE in local mode, THE SYSTEM SHALL use Supabase and require a signed-in session for every page.
3. THE UI SHALL NOT depend on which store is in use.
