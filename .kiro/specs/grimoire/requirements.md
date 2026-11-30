# Requirements: the Grimoire (an open cancellation atlas)

## Requirements

### R1. The atlas
1. THE SYSTEM SHALL keep the atlas in one JSON file in the repo, described by a JSON Schema, under the project's MIT license.
2. Each entry SHALL have an id, a name, a cancel page (https, or an app path for the sample store), at least one step, a difficulty from 1 to 5, and a list of dark patterns.
3. IF an entry for a real vendor lists a dark pattern, THEN it SHALL cite at least one public record and explain it in notes. The test suite SHALL fail otherwise.
4. Vendor ids SHALL be unique.

### R2. The page
1. THE SYSTEM SHALL list every vendor with its difficulty, steps, cancel page, sourced tricks and notes.
2. THE SYSTEM SHALL search by name, alias and domain, and start from `?q=`.
3. THE SYSTEM SHALL mark vendors that live in the House as active feeders and offer Send the Exorcist for them.

### R3. Everywhere else
1. WHEN a feeder has no cancel steps or page of its own, THE SYSTEM SHALL show the Grimoire's, in its details and in rite packets.
2. THE SYSTEM SHALL answer "how do I cancel X" in the Confessor through a `cancel_guide` tool, with and without a language model.
3. THE SYSTEM SHALL expose `cancel_guide` read-only through the MCP server, gated by the House's AI-privacy setting for feeders.
4. THE SYSTEM SHALL keep the extension's copy identical to the repo's atlas.
