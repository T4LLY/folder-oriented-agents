## ADDED Requirements

### Requirement: Parallel Policy Resolves To One Effective Bucket
When `parallel` is configured, FOA MUST resolve the effective inference limit in exact provider/model, provider default, then global default order, and MUST account each request only in the selected effective bucket.

#### Scenario: Exact model override exists
- **GIVEN** a provider default and a more specific model limit
- **WHEN** that provider/model starts inference
- **THEN** the model limit is selected
- **AND** capacity is accounted in that model bucket rather than the provider/global bucket

### Requirement: Inference Limiter Is Keyed FIFO Only
FOA MUST implement inference concurrency as a small keyed FIFO permit gate and MUST NOT add hierarchy scheduling, Task objects, retries, persistence, or write ownership to the limiter.

#### Scenario: Two Sessions wait in one full bucket
- **GIVEN** one bucket is at its configured limit
- **AND** Session B waits before Session C
- **WHEN** capacity is released
- **THEN** Session B acquires before Session C

### Requirement: Acquire Uses Resolved OpenCode Request Context
FOA MUST acquire in `chat.params` only after Phase F activation, only for compiled FOA Agents, and MUST use the hook's resolved `model.providerID` and `model.id` rather than re-resolving settings.

#### Scenario: Non-FOA Agent sends a request
- **GIVEN** Phase H is active
- **WHEN** `chat.params` is called for an Agent outside the compiled FOA Agent set
- **THEN** FOA does not consume limiter capacity

### Requirement: Permit Is Released Before Tool Execution
FOA MUST release a Session's held inference permit in `tool.execute.before` and MUST NOT hold inference capacity across tool execution or the standard Task lifecycle.

#### Scenario: Limit one parent delegates to child
- **GIVEN** parent inference holds the only permit
- **AND** the parent produces a standard Task tool call
- **WHEN** `tool.execute.before` runs for the parent
- **THEN** the parent permit is released before Task execution
- **AND** child inference can acquire without parent/child deadlock

### Requirement: Session Events Provide Completion Fallback
FOA MUST release or cancel permits on `session.idle`, `session.error`, and `session.deleted`, MAY treat `session.status` idle as defensive compatibility input, and MUST make duplicate release/cancel safe.

#### Scenario: Text-only inference reaches idle
- **GIVEN** a Session holds an inference permit and produces no tool call
- **WHEN** OpenCode emits `session.idle`
- **THEN** FOA releases the permit

### Requirement: Waiting Cancellation And Disposal Do Not Own Session Execution
FOA MUST reject/cancel waiting permit promises when the Session terminates or the limiter is disposed, MUST clear local accounting, and MUST NOT abort OpenCode Sessions itself.

#### Scenario: Waiting Session is deleted
- **GIVEN** a Session is waiting for capacity
- **WHEN** `session.deleted` is received
- **THEN** the waiting acquire is canceled
- **AND** FOA does not issue a Session abort

### Requirement: Parallel Omission Leaves OpenCode Unrestricted By FOA
When plugin options omit `parallel`, FOA MUST NOT create or expose an inference limiter policy and MUST leave provider/OpenCode concurrency behavior unchanged.

#### Scenario: Parallel option is absent
- **WHEN** the plugin completes startup preflight
- **THEN** no Phase H resource hooks are installed
- **AND** only the existing config behavior remains
