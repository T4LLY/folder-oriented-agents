## Purpose

Define static Agent configuration, host-specific registration, topology-owned permissions, and fail-closed activation across OpenCode generations.

## Requirements

### Requirement: Agent Config Uses Compiled Static Sources
FOA MUST compile each Phase E Agent into an OpenCode Agent config entry that preserves validated settings, uses the compiled static prompt, uses canonical non-root description, defaults root mode to `primary` and non-root mode to `subagent`, and preserves an explicit valid mode.

#### Scenario: Root and child omit mode
- **GIVEN** a compiled root and non-root child whose settings omit `mode`
- **WHEN** Phase F compiles their Agent config entries
- **THEN** the root mode is `primary`
- **AND** the child mode is `subagent`

### Requirement: Delegation Permission Is Generated From Direct Children Only
FOA MUST generate a deny-all plus exact direct-child allowlist from filesystem topology. V1 MUST render that authority as `permission.task`; V2 MUST render it as OpenCode's `subagent` rules through OVA. FOA MUST preserve other validated permission intent and MUST NOT allow settings to override the topology-generated delegation policy.

#### Scenario: Parent has one child and one grandchild
- **GIVEN** `orchestrator -> explorer -> tracer`
- **WHEN** FOA compiles orchestrator authorization for either host generation
- **THEN** `*` is denied
- **AND** `explorer` is allowed
- **AND** `tracer` is not allowed by the orchestrator delegation rule

### Requirement: Action-Form Permission Is Minimally Normalized
When validated Agent permission is one OpenCode action string, FOA MUST preserve its semantics as a wildcard permission entry before adding topology-generated delegation rules, and MUST NOT recreate unrelated OpenCode normalizer behavior.

#### Scenario: Agent permission is deny
- **GIVEN** the selected Agent settings file contains `permission: "deny"`
- **WHEN** Phase F compiles the Agent permission
- **THEN** the resulting permission contains `"*": "deny"`
- **AND** it also contains the topology-generated delegation rule for the selected host generation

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

### Requirement: Tool Names Do Not Cause Agent Collision
FOA MUST treat Agent and tool namespaces as separate and MUST NOT reject an Agent solely because its ID matches a tool ID.

#### Scenario: Child is named task
- **GIVEN** a direct child Agent named `task`
- **WHEN** Phase F performs collision checks
- **THEN** the ID is accepted unless it collides with an Agent identity

### Requirement: Subagent Depth Is Host-Owned
FOA MUST NOT create, infer, raise, or overwrite any host subagent-depth setting. V1 `subagent_depth` and V2 `experimental.subagent_depth` MUST be configured by the user in OpenCode settings. The compiled hierarchy maximum depth MAY be used for diagnostics or verification, but not for a config mutation.

#### Scenario: Configured depth is below hierarchy depth
- **GIVEN** a hierarchy containing a grandchild
- **AND** the host-configured depth prevents reaching that grandchild
- **WHEN** FOA registers Agents
- **THEN** FOA does not modify the host depth setting
- **AND** OpenCode remains responsible for refusing depth-exceeding delegation

### Requirement: Config Mutation Occurs Only After Complete Preflight
FOA MUST reject its internal and built-in Agent ID conflicts and collisions visible through the host registration preflight; it MUST construct complete Agent and permission plans before activation. OpenCode owns cross-plugin transform replay and arbitration after FOA preflight.

#### Scenario: Collision is discovered
- **GIVEN** input config collides with an FOA Agent
- **WHEN** Phase F installation is attempted
- **THEN** no FOA Agent or permission plan is committed

### Requirement: Activation Gate Opens Only After Stage B Success
FOA MUST keep its plugin-local activation gate inactive until host-specific registration and delegation authorization have succeeded and MUST return it to inactive on registration or permission failure.

#### Scenario: Config collision occurs
- **GIVEN** Stage A startup preflight succeeded
- **AND** Stage B finds an Agent collision
- **WHEN** the config hook completes
- **THEN** the host config is not partially installed
- **AND** FOA remains inactive
- **AND** OpenCode host continuation is permitted

### Requirement: V2 Uses OVA Registration And Permission Capabilities
FOA V2 MUST use OVA `agentRegistration` and `agentPermissionRules` to install statically compiled Agents and ordered permissions. Registration MUST precede permission application, and failures MUST leave FOA inactive without host-wide process termination. V1 MUST retain its established public configuration integration until behavioral parity is established.

#### Scenario: V2 permission registration rejects a missing Agent
- **GIVEN** a complete FOA registration plan
- **AND** an Agent required by its permission plan is absent
- **WHEN** OVA applies the permission rules
- **THEN** FOA activation fails closed
- **AND** no partial direct-child permission grant is accepted as successful activation

### Requirement: Generation-Specific Settings Must Not Be Silently Dropped
FOA MUST preserve the accepted meaning of `settings.json` and `settings.jsonc` when targeting V1 or V2. If a source setting lacks a verified V2 representation, FOA MUST reject that V2 activation until a contract decision is approved, rather than ignoring or approximating the setting. In particular, standalone `variant` without explicit `model` remains an unresolved V2 contract case and MUST NOT be silently discarded.

#### Scenario: V2 receives a standalone variant
- **GIVEN** an Agent settings file specifies `variant` but omits `model`
- **WHEN** FOA prepares its V2 Agent registration
- **THEN** FOA does not silently drop `variant` or substitute a model
- **AND** V2 activation is blocked until the variant contract has been settled

### Requirement: Generation-Neutral Agent Plans Precede Host Rendering
FOA MUST derive ordered readonly Agent plans from the compiled hierarchy without selecting a V1/V2 permission namespace. Each plan MUST retain validated settings, final prompt, applicable description, effective mode, and exact direct-child IDs. Host-specific permission and Agent configuration rendering MUST remain separate from these plans.

#### Scenario: A parent and child are planned before V1 rendering
- **GIVEN** a hierarchy with an orchestrator and one direct child, plus validated model and permission settings
- **WHEN** FOA creates the host-neutral plans
- **THEN** the plans retain order, validated settings and each Agent's direct-child IDs
- **AND** no plan introduces `permission.task` or `permission.subagent`
- **AND** rendering those plans to V1 produces the same Agent config as the existing public V1 compilation entry point

### Requirement: Native V2 Registry Verification Can Run In An Isolated Process
FOA MUST provide a one-command native V2 registry/reload probe that builds the package, creates a disposable three-level hierarchy, configures the plugin only on a spawned OpenCode 2 server, and verifies its live plugin and Agent registry. It MUST NOT alter existing user config, reuse/reload a running server or call an LLM. It MUST stop the child and remove the fixture on success and failure. This MUST NOT be claimed as proof of actual delegation, inference or global depth behavior.

#### Scenario: Native test is launched without a configured server
- **GIVEN** OpenCode 2 is installed but no FOA plugin is registered on an existing server
- **WHEN** the isolated native probe is invoked
- **THEN** it loads a temporary FOA plugin and preset in its own server process
- **AND** it verifies the live registered Agent hierarchy and permission rules
- **AND** it cleans up the child server and temporary config without modifying the user's normal configuration
