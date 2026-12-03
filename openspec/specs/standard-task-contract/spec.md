## Purpose

Define the OpenCode-owned delegation, child Session lifecycle, depth, resume, and native contract verification boundary.

## Requirements

### Requirement: OpenCode Standard Task Owns Delegation Runtime
FOA MUST rely on the host standard delegation contract (V1 `task`, V2 `subagent`) for Agent authorization and child Session lifecycle, and MUST NOT implement a parallel FOA Task runtime. Generation-specific resume, model/variant inheritance, error, cancellation, and background semantics MUST be verified before FOA claims support, rather than assumed identical.

#### Scenario: Parent delegates to direct child
- **GIVEN** FOA generated a host-specific delegation permission rule that allows a direct child
- **WHEN** the host standard delegation tool executes that child Agent
- **THEN** OpenCode evaluates the task permission and resolves the Agent
- **AND** OpenCode owns the child Session and execution lifecycle

### Requirement: OpenCode Standard Task Owns Session Depth And Resume
FOA MUST NOT write subagent-depth configuration. OpenCode MUST own ancestry/depth enforcement and its generation-specific resume behavior; FOA MUST NOT emulate V1 `task_id` semantics on V2 without host evidence.

#### Scenario: Nested delegation reaches configured depth
- **GIVEN** the user configured subagent depth in OpenCode
- **WHEN** OpenCode evaluates a nested delegation
- **THEN** OpenCode computes depth from Session `parentID` ancestry
- **AND** OpenCode enforces the configured depth

### Requirement: OpenCode Standard Task Catalog Uses Generated Permission
FOA MUST delegate Agent discovery, visibility, and permission filtering to the active generation's standard delegation catalog, and MUST NOT implement a replacement catalog. V1 catalog ordering/`permission.task` behavior MUST remain unchanged; V2 catalog behavior MUST be verified against the V2 host rather than assumed identical.

#### Scenario: Grandchild is not directly allowed by orchestrator
- **GIVEN** `orchestrator -> explorer -> tracer`
- **AND** Phase F allows `explorer` but denies other task targets from `orchestrator`
- **WHEN** OpenCode builds orchestrator's standard delegation catalog
- **THEN** `explorer` is eligible for advertisement
- **AND** `tracer` is filtered out for the orchestrator

### Requirement: Contract Verification Uses Real OpenCode Source
FOA MUST verify the applicable host delegation contract against an actual OpenCode source checkout and MUST NOT replace that verification with an FOA Task simulator or an exact-version gate.

#### Scenario: Incompatible OpenCode source contract is supplied
- **GIVEN** the contract verifier is pointed at an OpenCode checkout whose required Task or plugin hook contract has changed
- **WHEN** verification runs
- **THEN** verification fails because required contract evidence is missing

### Requirement: FOA Exposes No Custom Delegation Tool
FOA MUST NOT register custom `delegate`, `delegate_parallel`, or Task/subagent wrapper tools on either host generation.

#### Scenario: Phase G production source is audited
- **WHEN** FOA production source is inspected
- **THEN** no custom delegation tool surface exists
- **AND** no Task/delegation scheduler or persistence runtime directory exists
