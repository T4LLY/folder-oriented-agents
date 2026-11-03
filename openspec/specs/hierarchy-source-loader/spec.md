## Purpose

Define how the selected FOA preset filesystem is validated and loaded into immutable compile input before ordering, prompt composition, OpenCode config mutation, or runtime resource hooks exist.

## ADDED Requirements

### Requirement: The Root Agent Is Fixed
FOA MUST load `<preset>/orchestrator` as the root Agent with ID `orchestrator`, depth `0`, no parent, and no required `description.md` or `parent.md`.

#### Scenario: Root-only preset is loaded
- **GIVEN** an ordinary `orchestrator` directory containing non-empty `agent.md` and valid `settings.json`
- **WHEN** Phase C loads the selected preset
- **THEN** the hierarchy root ID is `orchestrator`
- **AND** its depth is `0`
- **AND** its parent is absent

### Requirement: Direct Child Directories Define Topology
FOA MUST interpret every direct child directory of an Agent directory as a child Agent and MUST recursively load the complete tree. Entries whose name starts with `.` are tooling metadata: FOA MUST ignore them without following them, and MUST NOT ignore any other directory name.

#### Scenario: Nested directories are loaded
- **GIVEN** `orchestrator/explorer/tracer`
- **WHEN** Phase C loads the hierarchy
- **THEN** `explorer` is a direct child of `orchestrator`
- **AND** `tracer` is a direct child of `explorer`
- **AND** `tracer` has depth `2`

#### Scenario: Hidden tooling directories are present
- **GIVEN** `orchestrator/.git` and `orchestrator/worker/.vscode`
- **WHEN** Phase C loads the hierarchy
- **THEN** neither directory is loaded as an Agent or checked against the Agent ID syntax
- **AND** a non-hidden directory such as `My Agent` still fails closed as an invalid Agent ID

### Requirement: Agent IDs Are Folder Basenames And Globally Unique
FOA MUST use each non-root folder basename as its exact Agent ID, MUST require `^[a-z0-9_-]+$`, MUST reserve `orchestrator` for the root, and MUST reject duplicate IDs anywhere in the selected preset.

#### Scenario: Same child name exists under two parents
- **GIVEN** two different parent Agents that each contain a `worker` directory
- **WHEN** Phase C loads the hierarchy
- **THEN** loading fails closed with a duplicate Agent ID error

### Requirement: Required Agent Files Are Ordinary Files
FOA MUST require root `agent.md` and at least one Agent settings file, MUST require non-root `agent.md`, `description.md`, `parent.md`, and at least one Agent settings file, and MUST reject missing, symlinked, or non-regular required paths. Exactly one of `settings.jsonc` or `settings.json` MUST exist; when both exist FOA MUST fail closed instead of selecting, merging, or falling back between them.

#### Scenario: Non-root description is missing
- **GIVEN** a child Agent directory without `description.md`
- **WHEN** Phase C loads the hierarchy
- **THEN** loading fails closed

#### Scenario: Both settings formats exist
- **GIVEN** an Agent directory containing both `settings.jsonc` and `settings.json`
- **WHEN** Phase C loads the hierarchy
- **THEN** loading fails closed with an error naming both files
- **AND** FOA neither selects one of them nor merges them

### Requirement: Settings Syntax Follows The Selected Extension
FOA MUST parse `settings.json` as strict JSON and MUST parse `settings.jsonc` as JSON with line comments, block comments, and trailing commas. JSONC normalization MUST be implemented without adding a production dependency, and the normalized value MUST still be parsed by the platform JSON parser.

#### Scenario: JSONC contains comments and trailing commas
- **GIVEN** an Agent `settings.jsonc` containing comments and trailing commas
- **WHEN** Phase C loads the hierarchy
- **THEN** the settings are parsed and validated normally

#### Scenario: Strict JSON contains JSONC-only syntax
- **GIVEN** an Agent `settings.json` containing a comment or trailing comma
- **WHEN** Phase C loads the hierarchy
- **THEN** loading fails closed as invalid JSON

### Requirement: Required Markdown Is Non-Empty But Not Yet Canonicalized
FOA MUST reject required Markdown whose content is whitespace-only and MUST otherwise preserve the UTF-8 source string unchanged during Phase C.

#### Scenario: Parent routing file contains only whitespace
- **GIVEN** a non-root `parent.md` containing only spaces and line breaks
- **WHEN** Phase C loads the hierarchy
- **THEN** loading fails closed

### Requirement: Agent Directories Are Ordinary Directories
FOA MUST reject Agent directory symlinks/junctions detected through Node filesystem metadata before loading that Agent.

#### Scenario: Child Agent is a symlink to an external directory
- **GIVEN** a direct child entry that is a filesystem symlink or junction
- **WHEN** Phase C scans the parent Agent
- **THEN** loading fails closed

### Requirement: Settings Use The Hook-Safe Contract Envelope
FOA MUST accept only `model`, `variant`, `temperature`, `top_p`, `mode`, `hidden`, `color`, `steps`, `options`, and `permission` in the selected Agent settings file, MUST allow `{}`, and MUST validate only the canonical contract-known basic shapes.

#### Scenario: Unknown or deprecated settings field is present
- **GIVEN** the selected Agent settings file contains `prompt`, `tools`, `maxSteps`, `skills`, `mcps`, or another unknown top-level field
- **WHEN** Phase C validates settings
- **THEN** loading fails closed

### Requirement: Task Permission Is Reserved For Topology
FOA MUST reject explicit topology-controlled delegation permissions (`permission.task` or `permission.subagent`) in the selected Agent settings file while allowing other contract-compatible permission structures; the delegation namespace is reserved regardless of the target generation.

#### Scenario: Agent settings attempt to allow a task target
- **GIVEN** the selected Agent settings file contains `permission.task` or `permission.subagent`
- **WHEN** Phase C validates settings
- **THEN** loading fails closed

### Requirement: Phase C Produces Readonly Compile Input Only
FOA MUST produce readonly Agent source records, a readonly Agent map, deterministic source ordering, and the hierarchy maximum depth, and MUST NOT add execution state or runtime registry behavior.

#### Scenario: Nested hierarchy is loaded
- **GIVEN** a valid hierarchy with deepest Agent depth `2`
- **WHEN** loading completes
- **THEN** `maxDepth` is `2`
- **AND** the result contains only static source/topology/settings data

### Requirement: Settings Validation Is Generation-Neutral Before Host Translation
FOA MUST preserve the validated settings source unchanged until it crosses the V1/V2 host mapping boundary. A host-specific permission namespace translation (for example V1 `bash` to V2 `shell`) MUST preserve observed authorization behavior and MUST NOT alter source files or invent fallback values.

#### Scenario: V1 settings target V2
- **GIVEN** an Agent settings file contains a valid V1 `permission.bash` rule
- **WHEN** FOA prepares the V2 permission plan
- **THEN** the host-specific rule is translated to the corresponding `shell` namespace
- **AND** its effective allow/deny behavior is preserved or activation fails closed
