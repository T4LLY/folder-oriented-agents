## MODIFIED Requirements

### Requirement: Delegation Permission Is Generated From Direct Children Only
FOA MUST compile deny-by-default, direct-child-only delegation authority. It MUST target V1 `permission.task` and V2 `subagent` through OVA with the same effective authorization, preserving unrelated validated permissions and blocking settings overrides of the delegation namespace.

#### Scenario: Root attempts grandchild delegation
- **GIVEN** `orchestrator -> explorer -> tracer`
- **WHEN** the host evaluates orchestrator's generated delegation rules
- **THEN** `explorer` is allowed and `tracer` is denied

### Requirement: Subagent Depth Is Host-Owned
FOA MUST NOT set, raise, overwrite, or infer a host subagent-depth setting. Users configure the V1 or V2 host-global setting and OpenCode MUST enforce its own ancestry restriction.

#### Scenario: Hierarchy depth exceeds host setting
- **GIVEN** a nested FOA hierarchy
- **WHEN** Agents are registered on a host with insufficient depth
- **THEN** FOA leaves host depth unchanged
- **AND** host delegation enforces its restriction

### Requirement: Existing And Built-In Agent Collisions Fail Closed
FOA MUST reject collisions with the effective native Agent set, including built-ins and configured/other-plugin Agents. It MUST NOT overwrite a colliding entry, including if an early native list is incomplete.

#### Scenario: Host Agent appears after an early list
- **GIVEN** an FOA Agent ID conflicts with a configured host Agent
- **WHEN** V2 transforms apply
- **THEN** FOA fails closed rather than overwrite that Agent

## ADDED Requirements

### Requirement: Host-Specific Registration Uses OVA
V2 FOA MUST use OVA Agent registration and permission capabilities, and MUST NOT claim successful activation when either step is incomplete. V1 behavior MUST remain available throughout migration.

#### Scenario: A required V2 Agent cannot receive permissions
- **WHEN** OVA fails to apply the required ordered rules
- **THEN** FOA remains inactive
- **AND** no partially initialized V2 integration is declared supported
