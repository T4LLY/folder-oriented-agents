## MODIFIED Requirements

### Requirement: Delegation Permission Is Generated From Direct Children Only
FOA MUST generate a deny-all plus exact direct-child allowlist from filesystem topology. V1 MUST render that authority as `permission.task`; V2 MUST render it as OpenCode's `subagent` rules through OVA. FOA MUST preserve other validated permission intent and MUST NOT allow settings to override the topology-generated delegation policy.

#### Scenario: Parent has one child and one grandchild
- **GIVEN** `orchestrator -> explorer -> tracer`
- **WHEN** FOA compiles orchestrator authorization for either host generation
- **THEN** `*` is denied
- **AND** `explorer` is allowed
- **AND** `tracer` is not allowed by the orchestrator delegation rule

#### Scenario: Root attempts grandchild delegation
- **GIVEN** `orchestrator -> explorer -> tracer`
- **WHEN** the host evaluates orchestrator's generated delegation rules
- **THEN** `explorer` is allowed and `tracer` is denied

### Requirement: Subagent Depth Is Host-Owned
FOA MUST NOT create, infer, raise, or overwrite any host subagent-depth setting. V1 `subagent_depth` and V2 `experimental.subagent_depth` MUST be configured by the user in OpenCode settings. The compiled hierarchy maximum depth MAY be used for diagnostics or verification, but not for a config mutation.

#### Scenario: Configured depth is below hierarchy depth
- **GIVEN** a hierarchy containing a grandchild
- **AND** the host-configured depth prevents reaching that grandchild
- **WHEN** FOA registers Agents
- **THEN** FOA does not modify the host depth setting
- **AND** OpenCode remains responsible for refusing depth-exceeding delegation

#### Scenario: Hierarchy depth exceeds host setting
- **GIVEN** a nested FOA hierarchy
- **WHEN** Agents are registered on a host with insufficient depth
- **THEN** FOA leaves host depth unchanged
- **AND** host delegation enforces its restriction

### Requirement: Existing And Built-In Agent Collisions Fail Closed
FOA MUST reject a reserved built-in Agent ID and any collision visible in its registration preflight, without renaming or prefixing identities. V1 checks the mutable host config and V2 checks OVA's native `agent.list()` snapshot; OpenCode owns cross-plugin races, replay ordering and Agent namespace arbitration after that snapshot. FOA MUST NOT claim exclusive host namespace ownership.

#### Scenario: Existing orchestrator config is present
- **GIVEN** input config already contains Agent key `orchestrator`
- **WHEN** Phase F plans activation
- **THEN** activation fails closed
- **AND** the existing Agent map remains unchanged

#### Scenario: FOA child is named explore
- **GIVEN** a valid FOA child Agent named `explore`
- **WHEN** Phase F plans activation
- **THEN** activation fails because `explore` is a reserved built-in Agent ID

#### Scenario: Host Agent appears after an early list
- **GIVEN** an FOA Agent ID conflicts with a configured host Agent
- **WHEN** V2 transforms apply
- **THEN** OpenCode remains responsible for arbitration of the competing transforms
- **AND** FOA only guarantees rejection of collisions visible at its own preflight

### Requirement: Native V2 Registry Verification Can Run In An Isolated Process
FOA MUST provide a one-command native V2 registry/reload probe that builds the package, creates a disposable three-level hierarchy, configures the plugin only on a spawned OpenCode 2 server, and verifies its live plugin and Agent registry. It MUST NOT alter existing user config, reuse/reload a running server or call an LLM. It MUST stop the child and remove the fixture on success and failure. This MUST NOT be claimed as proof of actual delegation, inference or global depth behavior.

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
