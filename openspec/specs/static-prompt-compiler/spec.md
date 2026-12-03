## Purpose

Define deterministic static prompt composition from canonical Markdown and reconciled direct-child order without runtime state.

## Requirements

### Requirement: Markdown Canonicalization Is Deterministic
FOA MUST remove a leading UTF-8 BOM, normalize CRLF and lone CR to LF, trim outer whitespace, preserve body formatting, and add no generated Markdown content.

#### Scenario: Equivalent source line endings are compiled
- **GIVEN** equivalent Markdown fragments encoded with LF, CRLF, or lone CR line endings
- **WHEN** Phase E canonicalizes them
- **THEN** the canonical strings are byte-identical

### Requirement: Own Agent Prompt Comes First
Each compiled Agent prompt MUST begin with the canonical content of that Agent's own `agent.md`.

#### Scenario: Agent has direct children
- **GIVEN** an Agent with a non-empty `agent.md` and two direct children
- **WHEN** its final prompt is compiled
- **THEN** the canonical `agent.md` is the first fragment

### Requirement: Only Direct-Child Parent Fragments Are Appended
FOA MUST append only the canonical `parent.md` of the Agent's direct children and MUST NOT append descendant routing fragments from deeper levels.

#### Scenario: Hierarchy contains parent, child, and grandchild
- **GIVEN** `orchestrator -> explorer -> tracer`
- **WHEN** Phase E compiles `orchestrator`
- **THEN** `explorer/parent.md` is appended
- **AND** `tracer/parent.md` is not present in the orchestrator prompt
- **AND** `tracer/parent.md` is appended to the explorer prompt

### Requirement: Child Fragment Order Uses Reconciled Order
FOA MUST consume the Phase D reconciled `childIds` order when appending direct-child routing fragments.

#### Scenario: Persistent order differs from lexical order
- **GIVEN** direct children `a` and `c` with `order.json` equal to `["c","a"]`
- **WHEN** Phase E compiles the parent prompt
- **THEN** `c/parent.md` precedes `a/parent.md`

### Requirement: Fragment Separator Is Exactly Double LF
FOA MUST join canonical prompt fragments with exactly `\n\n` and MUST NOT add generated headings or labels.

#### Scenario: Parent has two children
- **GIVEN** three canonical prompt fragments
- **WHEN** the final prompt is compiled
- **THEN** adjacent fragments are separated by exactly two LF bytes
- **AND** no `Child` heading is synthesized

### Requirement: Description Markdown Is Canonicalized Separately
FOA MUST canonicalize non-root `description.md` using the same Markdown canonicalization and MUST keep it separate from the Agent prompt.

#### Scenario: Description uses BOM and CRLF
- **GIVEN** a non-root description with a leading BOM and CRLF
- **WHEN** Phase E compiles the Agent
- **THEN** the compiled `description` has no BOM and uses LF
- **AND** it is not appended to the prompt

### Requirement: Compiled Data Is Readonly Static Configuration Input
Phase E MUST produce readonly compiled Agent/hierarchy data with final prompt, canonical description, topology, settings, and max depth, and MUST NOT add execution/session/Task state or raw `parentPrompt` routing fields.

#### Scenario: Compilation completes
- **GIVEN** a valid ordered hierarchy
- **WHEN** Phase E finishes
- **THEN** the compiled hierarchy preserves Agent order and max depth
- **AND** no runtime state is introduced
- **AND** raw parent routing fragments are absent from compiled Agent records
