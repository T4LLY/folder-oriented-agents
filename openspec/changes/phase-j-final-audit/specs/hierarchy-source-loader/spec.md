## MODIFIED Requirements

### Requirement: Required Agent Files Are Ordinary Files
FOA MUST require at least one ordinary Agent settings file per Agent. It MUST select `settings.jsonc` when present, otherwise `settings.json`, and MUST NOT merge the two files or fall back to `settings.json` after `settings.jsonc` has been selected.

#### Scenario: Both settings files exist
- **GIVEN** an Agent directory containing valid `settings.json` and `settings.jsonc`
- **WHEN** Phase C loads the hierarchy
- **THEN** only `settings.jsonc` supplies Agent settings

#### Scenario: Preferred JSONC is invalid
- **GIVEN** an Agent directory containing invalid `settings.jsonc` and valid `settings.json`
- **WHEN** Phase C loads the hierarchy
- **THEN** loading fails closed on `settings.jsonc`
- **AND** FOA does not fall back to `settings.json`

### Requirement: Settings Syntax Follows The Selected Extension
FOA MUST parse `settings.json` as strict JSON and MUST allow line comments, block comments, and trailing commas in `settings.jsonc`. JSONC support MUST add no production dependency and MUST delegate normalized structural parsing to `JSON.parse`.

#### Scenario: JSONC syntax is accepted only by JSONC settings
- **GIVEN** equivalent settings content containing comments and a trailing comma
- **WHEN** it is loaded from `settings.jsonc`
- **THEN** loading succeeds
- **WHEN** it is loaded from `settings.json`
- **THEN** loading fails closed
