## MODIFIED Requirements

### Requirement: Task Permission Is Reserved For Topology
FOA MUST reject both V1 `permission.task` and V2 `permission.subagent` inputs in Agent settings, because only compiled folder topology may define delegation authorization.

#### Scenario: Settings contain an explicit delegation allow
- **WHEN** an Agent settings file contains `permission.task` or `permission.subagent`
- **THEN** loader validation rejects the settings before registration
