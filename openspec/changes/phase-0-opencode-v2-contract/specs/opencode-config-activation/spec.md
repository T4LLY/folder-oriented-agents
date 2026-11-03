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
FOA MUST reject built-in Agent IDs and collisions observable in OVA's initial native Agent list. OpenCode owns cross-plugin transform arbitration, replay and collisions introduced after this snapshot; FOA MUST NOT claim exclusive ownership.

#### Scenario: Host Agent appears after an early list
- **GIVEN** an FOA Agent ID conflicts with a configured host Agent
- **WHEN** V2 transforms apply
- **THEN** OpenCode remains responsible for arbitration of the competing transforms
- **AND** FOA only guarantees rejection of collisions visible at its own preflight

## ADDED Requirements

### Requirement: Host-Specific Registration Uses OVA
V2 FOA MUST use OVA Agent registration and permission capabilities, and MUST NOT claim successful activation when either step is incomplete. V1 behavior MUST remain available throughout migration.

#### Scenario: A required V2 Agent cannot receive permissions
- **WHEN** OVA fails to apply the required ordered rules
- **THEN** FOA remains inactive
- **AND** no partially initialized V2 integration is declared supported

### Requirement: V2 Permission Plans Preserve Ordering And Topology Authority
FOA MUST translate validated permission groups into OVA's ordered permission representation before installing native transforms. V2 MUST translate `bash` to `shell` without modifying the underlying preset data. When both source `bash` and `shell` normalize to one V2 namespace, FOA MUST reject planning rather than reorder, discard, or silently merge permissions. V2 topology-generated `subagent` authorization MUST be appended last, containing `* deny` followed by exact allows for direct children.

#### Scenario: Wildcard deny with direct-child exception
- **GIVEN** orchestrator's validated permission is the action-form `deny`
- **AND** explorer is its direct child while tracer is only its grandchild
- **WHEN** V2 permission rules are prepared
- **THEN** wildcard deny precedes the topology-generated `subagent` group
- **AND** the `subagent` group's last matching rule allows explorer but denies tracer

#### Scenario: Both legacy bash and native shell permissions are supplied
- **GIVEN** one settings object has `permission.bash` and `permission.shell`
- **WHEN** V2 permission rules are planned
- **THEN** planning fails before any native transform is installed
- **AND** FOA does not choose which source rule wins

### Requirement: V2 Capability Preparation Is All-Or-Nothing
FOA MUST complete validation of Agent definitions, required direct-child Agent references, and per-Agent permission groups before returning OVA registration and permission bindings. Host arbitration of independently registered V2 transforms belongs to OpenCode; FOA MUST reject invalid preflight plans and detected setup failures without claiming exclusivity.

#### Scenario: A direct child is missing from the planned namespace
- **GIVEN** an Agent plan lists a direct child absent from all Agent definitions
- **WHEN** FOA prepares both V2 capability bindings
- **THEN** preparation fails with an explicit missing-child error
- **AND** neither registration nor permission transforms are installed

### Requirement: Native V2 Registry Verification Can Run In An Isolated Process
FOA MUST provide a one-command native V2 registry and reload probe that builds the package, creates a disposable three-level hierarchy, supplies plugin configuration only to a spawned OpenCode 2 server, and verifies its live plugin and Agent registry. The probe MUST not change the user's existing OpenCode config, reuse/reload a running server, or call an LLM. It MUST stop its child process and remove the test fixture after successful and failed probes. This check MUST NOT be represented as proof of actual delegation, inference or global depth behavior.

#### Scenario: Native test is launched without a configured server
- **GIVEN** OpenCode 2 is installed but no FOA plugin is registered on an existing server
- **WHEN** the isolated native probe is invoked
- **THEN** it loads a temporary FOA plugin and preset in its own server process
- **AND** it verifies the live registered Agent hierarchy and permission rules
- **AND** it cleans up the child server and temporary config without modifying the user's normal configuration

#### Scenario: Native reload exposes a transient empty plugin generation
- **GIVEN** the isolated native probe has verified registered FOA Agents before reload
- **WHEN** `location.reload` returns while the restarted plugin generation is still absent or inactive
- **THEN** the probe retries observing plugin activation for a bounded interval before auditing Agents
- **AND** a failed plugin setup or invalid effective Agent permissions still fails the probe
- **AND** a plugin generation that remains absent after the interval is reported as a native host reload failure, not as successful FOA activation

#### Scenario: Native reload must not accept the pre-reload generation
- **GIVEN** the isolated native probe has verified registered FOA Agents before reload
- **WHEN** the probe changes the fixture's root prompt before requesting `location.reload`
- **THEN** only a registry matching the changed prompt passes, and a registry still showing the previous generation is retried for the bounded interval
- **AND** a registry that never matches is reported as a reload failure with the last Agent mismatch
- **AND** the manual probe, which must not change the user's preset, states that its reload PASS cannot be distinguished from the previous generation
