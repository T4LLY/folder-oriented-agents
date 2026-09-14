## ADDED Requirements

### Requirement: Agent Config Uses Compiled Static Sources
FOA MUST compile each Phase E Agent into an OpenCode Agent config entry that preserves validated settings, uses the compiled static prompt, uses canonical non-root description, defaults root mode to `primary` and non-root mode to `subagent`, and preserves an explicit valid mode.

#### Scenario: Root and child omit mode
- **GIVEN** a compiled root and non-root child whose settings omit `mode`
- **WHEN** Phase F compiles their Agent config entries
- **THEN** the root mode is `primary`
- **AND** the child mode is `subagent`

### Requirement: Task Permission Is Generated From Direct Children Only
FOA MUST generate `permission.task` from filesystem topology as deny-all plus allow rules for the Agent's direct children, MUST preserve non-task settings permission, and MUST NOT allow the selected Agent settings file to override the generated task rule.

#### Scenario: Parent has one child and one grandchild
- **GIVEN** `orchestrator -> explorer -> tracer`
- **WHEN** Phase F compiles orchestrator permission
- **THEN** `*` is denied
- **AND** `explorer` is allowed
- **AND** `tracer` is not allowed by the orchestrator task rule

### Requirement: Action-Form Permission Is Minimally Normalized
When validated Agent permission is one OpenCode action string, FOA MUST preserve its semantics as a wildcard permission entry before adding generated `permission.task`, and MUST NOT recreate unrelated OpenCode normalizer behavior.

#### Scenario: Agent permission is deny
- **GIVEN** the selected Agent settings file contains `permission: "deny"`
- **WHEN** Phase F compiles the Agent permission
- **THEN** the resulting permission contains `"*": "deny"`
- **AND** it also contains the topology-generated `task` rule

### Requirement: Existing And Built-In Agent Collisions Fail Closed
FOA MUST reject an FOA Agent ID that already exists as an input `config.agent` key or matches a reserved OpenCode built-in Agent ID, and MUST NOT overwrite, rename, or prefix either identity.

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

### Requirement: Subagent Depth Never Decreases
FOA MUST set the next OpenCode `subagent_depth` to `max(existing ?? 1, hierarchy.maxDepth)` and MUST NOT implement a separate runtime depth scheduler.

#### Scenario: Hierarchy requires depth two
- **GIVEN** hierarchy max depth is `2`
- **AND** existing `subagent_depth` is `1`
- **WHEN** Phase F installs the config
- **THEN** `subagent_depth` becomes `2`

#### Scenario: Existing depth is larger
- **GIVEN** hierarchy max depth is `2`
- **AND** existing `subagent_depth` is `5`
- **WHEN** Phase F installs the config
- **THEN** `subagent_depth` remains `5`

### Requirement: Config Mutation Occurs Only After Complete Preflight
FOA MUST validate collisions and construct the complete next Agent map and depth before mutating the config hook input, so a planning failure cannot leave a prefix of FOA Agents installed.

#### Scenario: Collision is discovered
- **GIVEN** input config collides with an FOA Agent
- **WHEN** Phase F installation is attempted
- **THEN** neither the Agent map nor `subagent_depth` is changed

### Requirement: Activation Gate Opens Only After Stage B Success
FOA MUST keep its plugin-local activation gate inactive until the config hook completes Phase F installation successfully and MUST return it to inactive on a Phase F config error.

#### Scenario: Config collision occurs
- **GIVEN** Stage A startup preflight succeeded
- **AND** Stage B finds an Agent collision
- **WHEN** the config hook completes
- **THEN** the host config is not partially installed
- **AND** FOA remains inactive
- **AND** OpenCode host continuation is permitted
