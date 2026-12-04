# Requirements: The Dungeon (intelligence center)

The Dungeon is where the House is investigated. It is not a second dashboard: every room ends in a verdict and a next action.

## Requirements

### R1. Vitality
1. THE SYSTEM SHALL compute vitality from 0 to 100 and explain every point lost (dormant spend, weakening wards, active curses, price mutations, lapsed licenses).
2. THE SYSTEM SHALL keep vitality within 0 to 100 however many penalties apply.

### R2. Feeding Room
1. THE SYSTEM SHALL list the monthly drain per feeder and the total.
2. WHEN a feeder has no recorded use for two or more months AND the House has a reason to be sure it is unused, THE SYSTEM SHALL mark it `DORMANT BUT ALIVE` and say how many months it has been paid for without use. A reason is either the user's confirmation within the last 60 days, or that every place the user says they use it is a place the House can watch.
3. IF a feeder has no recorded use for two or more months but the House cannot see how it is used, THEN THE SYSTEM SHALL say `CAN'T TELL IF YOU USE IT`, SHALL NOT call it wasteful, SHALL NOT dock vitality, SHALL NOT propose an exorcism, and SHALL ask the user whether they still use it.
4. THE SYSTEM SHALL treat "no use recorded" and "never used" as different things, because a desktop app or a phone leaves no trace in a browser.
5. WHEN the user says they still use a feeder, THE SYSTEM SHALL reset its clock. WHEN the user says they have not touched it, THE SYSTEM SHALL record that confirmation, with its date, and use it for 60 days unless a later use is recorded.
6. WHEN a feeder's price rose within the last 60 days, THE SYSTEM SHALL mark it `THE CREATURE HAS GROWN` with the old and new price.
7. THE SYSTEM SHALL give every investigated feeder a verdict with a plain next action.

### R3. Verdicts
1. WHEN a feeder is confidently dormant AND has proof of purchase AND a known cancel path, THE SYSTEM SHALL say `SAFE TO EXORCISE` and name the date to cancel before.
2. IF a feeder is dormant but lacks proof or a cancel path, THEN THE SYSTEM SHALL say `INVESTIGATE FIRST` and name what is missing.
3. IF a commitment runs past today, THEN THE SYSTEM SHALL say `EXORCISE WITH CAUTION` and the date it ends.
4. IF a feeder is in use, THEN THE SYSTEM SHALL say `LET IT LIVE`.

### R4. Evidence Room
1. THE SYSTEM SHALL show, per object, the chain of proof found and what is missing (receipt, warranty, serial, model, coverage, estimated value).
2. THE SYSTEM SHALL label depreciated value as an estimate.

### R5. Alerts
1. THE SYSTEM SHALL derive alerts deterministically with stable ids so dismissals survive a re-scan.
2. WHEN an alert is dismissed, THE SYSTEM SHALL hide it. WHEN snoozed, THE SYSTEM SHALL hide it until the snooze ends.
3. THE SYSTEM SHALL sort alerts by severity, then by yearly savings.
4. THE SYSTEM SHALL offer a re-scan that refreshes rites and recall matches.

### R6. Curses
1. THE SYSTEM SHALL match a ward to an official CPSC recall only when brand and model both appear in the recall.
2. IF the recall service is unreachable, THEN THE SYSTEM SHALL fall back to a bundled real recall and say it is an offline copy.
3. THE SYSTEM SHALL NOT create a curse by hand.
4. THE SYSTEM SHALL run recall scans one after another, never side by side.
5. THE SYSTEM SHALL hold one hex per notice on a possession. Two recalls are one notice when they name the same product and one of them is an expansion of the other (CPSC words it "Expands Recall of…"), or when their titles are identical. The newest announcement is kept, and a hex the user already resolved or dismissed SHALL stay. Recalls of the same product that neither expand the other, and recalls of different products, SHALL remain separate hexes. Duplicates already saved SHALL be merged the next time a scan reports in.

### R7. Graveyard
1. THE SYSTEM SHALL show each defeated feeder with months fed, lifetime spend and money recovered, and the total recovered.
