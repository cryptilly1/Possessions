# Requirements: The Cauldron Rite and Evidence

Dropping a document into the app turns it into a ritual that ends in a prefilled, reviewable form.

## Requirements

### R1. The ritual
1. WHEN a file is dragged over the app, THE SYSTEM SHALL turn the screen into an underground dungeon with a boiling cauldron.
2. WHEN the file is dropped, THE SYSTEM SHALL animate the document into the pot from where it was dropped.
3. WHILE the document is being read, THE SYSTEM SHALL show the Exorcist stirring, for at least a minimum time so a fast answer never flashes by.
4. WHEN details are found, THE SYSTEM SHALL release one gem per fact, each with a label and value.
5. THE SYSTEM SHALL then show a form prefilled with those details.
6. THE ritual SHALL be driven by the real request. It SHALL NOT be a fake progress bar.

### R2. Failure
1. IF nothing readable is found, or the reader fails, THEN THE SYSTEM SHALL show the pot belching smoke, say why in plain words, and offer Try again, Fill it in by hand, and Close.
2. IF the file type is unsupported or too large, THEN THE SYSTEM SHALL say so.

### R3. Control and accessibility
1. THE SYSTEM SHALL let the user skip the animation, close with Escape, and reach the same flow through a file picker without dragging.
2. WHILE the user prefers reduced motion, THE SYSTEM SHALL show a still scene and short fades.
3. THE SYSTEM SHALL announce each phase to assistive technology.
4. THE SYSTEM SHALL NOT play sound.

### R4. Review before save
1. THE SYSTEM SHALL NOT save anything until the user presses a button.
2. THE SYSTEM SHALL let the user change the kind (feeder, ward, license, document) and every field.
3. THE SYSTEM SHALL offer "Keep as evidence only".
4. WHEN the user summons, THE SYSTEM SHALL keep the original file as evidence linked to the new possession.
5. IF the document is in a different currency from the House, THEN THE SYSTEM SHALL warn.
6. THE SYSTEM SHALL say when the reader was an offline stand-in.

### R5. Reading documents
1. THE SYSTEM SHALL read images with a vision model and PDFs from their text.
2. THE SYSTEM SHALL validate every extracted value, drop invalid ones instead of guessing, and trim text from the document.
3. THE SYSTEM SHALL treat document text as data and ignore instructions inside it.
4. THE SYSTEM SHALL limit upload size and requests per IP.

### R6. Evidence and statements
1. THE SYSTEM SHALL list evidence, open the original, link loose evidence to a possession, and delete it.
2. WHEN a bank CSV is uploaded, THE SYSTEM SHALL read it in the browser, never upload it, and propose the charges that repeat at a regular interval and similar amount as haunts.
3. THE SYSTEM SHALL ignore groceries, fuel and one-offs, and skip merchants already in the House.

### R7. Plans
1. WHERE the plan lacks document reading, THE SYSTEM SHALL say so and still allow filing by hand.
2. THE SYSTEM SHALL enforce import and document limits in the reducer.
