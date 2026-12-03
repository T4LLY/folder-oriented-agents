## MODIFIED Requirements

### Requirement: Task Permission Is Reserved For Topology
FOA MUST reject explicit topology-controlled delegation permissions (`permission.task` or `permission.subagent`) in the selected Agent settings file while allowing other contract-compatible permission structures; the delegation namespace is reserved regardless of the target generation.

#### Scenario: Agent settings attempt to allow a task target
- **GIVEN** the selected Agent settings file contains `permission.task` or `permission.subagent`
- **WHEN** Phase C validates settings
- **THEN** loading fails closed

#### Scenario: Settings contain an explicit delegation allow
- **WHEN** an Agent settings file contains `permission.task` or `permission.subagent`
- **THEN** loader validation rejects the settings before registration
