## MODIFIED Requirements

### Requirement: Acquire Uses Resolved OpenCode Request Context
FOA MUST acquire through the applicable OVA model-request gate only after host-specific Agent and permission activation, only for compiled FOA Agents, and MUST use the host-resolved provider/model identity rather than re-resolving settings.

#### Scenario: Non-FOA Agent sends a request
- **GIVEN** Phase H is active
- **WHEN** the active host reports a request for an Agent outside the compiled FOA Agent set
- **THEN** FOA does not consume limiter capacity

#### Scenario: V2 Agent registration fails
- **WHEN** a V2 Agent cannot be safely registered
- **THEN** FOA does not activate an inference limiter for that incomplete FOA setup
