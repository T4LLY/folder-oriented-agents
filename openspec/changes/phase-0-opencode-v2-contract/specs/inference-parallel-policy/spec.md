## MODIFIED Requirements

### Requirement: Acquire Uses Resolved OpenCode Request Context
FOA MUST use the active host generation's OVA request gate after successful Agent/permission activation and MUST account limits by the resolved provider/model ID only for FOA Agents.

#### Scenario: V2 Agent registration fails
- **WHEN** a V2 Agent cannot be safely registered
- **THEN** FOA does not activate an inference limiter for that incomplete FOA setup
