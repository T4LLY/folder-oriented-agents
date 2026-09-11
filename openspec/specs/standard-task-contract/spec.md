## ADDED Requirements

### Requirement: OpenCode Standard Task Owns Delegation Runtime
FOA MUST rely on the OpenCode standard `task` contract for subagent selection, depth enforcement, authorization, child Session lifecycle, resume, model/variant inheritance, error propagation, foreground cancellation, and configured background execution, and MUST NOT implement a parallel FOA Task runtime.

#### Scenario: Parent delegates to direct child
- **GIVEN** Phase F generated a `permission.task` rule that allows a direct child
- **WHEN** OpenCode standard `task` executes that child Agent
- **THEN** OpenCode evaluates the task permission and resolves the Agent
- **AND** OpenCode owns the child Session and execution lifecycle

### Requirement: OpenCode Standard Task Owns Session Depth And Resume
FOA MUST provide only `subagent_depth` configuration data and MUST leave actual Session ancestry traversal and `task_id` resume behavior to OpenCode standard `task`.

#### Scenario: Nested delegation reaches configured depth
- **GIVEN** FOA raised `subagent_depth` to the hierarchy maximum
- **WHEN** OpenCode standard `task` evaluates a nested delegation
- **THEN** OpenCode computes depth from Session `parentID` ancestry
- **AND** OpenCode enforces the configured depth

### Requirement: OpenCode Standard Task Catalog Uses Generated Permission
FOA MUST rely on OpenCode's standard Task catalog to enumerate non-primary Agents, filter them with `permission.task`, sort visible Agent names lexically, and use Agent descriptions.

#### Scenario: Grandchild is not directly allowed by orchestrator
- **GIVEN** `orchestrator -> explorer -> tracer`
- **AND** Phase F allows `explorer` but denies other task targets from `orchestrator`
- **WHEN** OpenCode builds orchestrator's Task catalog
- **THEN** `explorer` is eligible for advertisement
- **AND** `tracer` is filtered out for the orchestrator

### Requirement: Contract Verification Uses Real OpenCode Source
FOA MUST verify the Phase G host contract against an actual OpenCode source checkout and MUST NOT replace that verification with an FOA Task simulator or an exact-version gate.

#### Scenario: Incompatible OpenCode source contract is supplied
- **GIVEN** the contract verifier is pointed at an OpenCode checkout whose required Task or plugin hook contract has changed
- **WHEN** verification runs
- **THEN** verification fails because required contract evidence is missing

### Requirement: FOA Exposes No Custom Delegation Tool
FOA MUST NOT register custom `delegate`, `delegate_parallel`, or Task wrapper tools in Phase G.

#### Scenario: Phase G production source is audited
- **WHEN** FOA production source is inspected
- **THEN** no custom delegation tool surface exists
- **AND** no Task/delegation scheduler or persistence runtime directory exists
