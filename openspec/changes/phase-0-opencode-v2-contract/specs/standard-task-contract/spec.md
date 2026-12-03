## MODIFIED Requirements

### Requirement: OpenCode Standard Task Owns Session Depth And Resume
FOA MUST NOT write subagent-depth configuration. OpenCode MUST own ancestry/depth enforcement and its generation-specific resume behavior; FOA MUST NOT emulate V1 `task_id` semantics on V2 without host evidence. FOA MUST NOT implement a depth/resume runtime.

#### Scenario: Nested delegation reaches configured depth
- **GIVEN** the user configured subagent depth in OpenCode
- **WHEN** OpenCode evaluates a nested delegation
- **THEN** OpenCode computes depth from Session `parentID` ancestry
- **AND** OpenCode enforces the configured depth

#### Scenario: User configures depth in OpenCode
- **WHEN** nested delegation exceeds the configured host maximum
- **THEN** the host rejects it
- **AND** FOA does not change global or project depth settings
