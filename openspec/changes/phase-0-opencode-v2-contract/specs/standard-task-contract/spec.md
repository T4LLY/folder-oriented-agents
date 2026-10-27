## MODIFIED Requirements

### Requirement: OpenCode Standard Task Owns Session Depth And Resume
FOA MUST NOT write subagent-depth configuration or implement a depth/resume runtime. OpenCode V1/V2 MUST own ancestry enforcement and its native continuation/resume semantics.

#### Scenario: User configures depth in OpenCode
- **WHEN** nested delegation exceeds the configured host maximum
- **THEN** the host rejects it
- **AND** FOA does not change global or project depth settings
