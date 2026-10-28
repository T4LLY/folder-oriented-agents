## Architecture

### Preserve a single hierarchy compiler

FOA keeps filesystem parsing, `order.json`, prompts, topology, collision policy, and inference limiter as consumer-owned pure/static behavior. Host-specific output is isolated at the boundary: V1 retains its established public `config` route until parity is verified; V2 uses OVA 0.4.4 `agentRegistration` and `agentPermissionRules`, with `modelRequestGate`, `toolBeforeExecution`, `hostEventDelivery`, and lifecycle capabilities where configured. No independent Task runtime or delegation tool is added.

### Phase 1: Explicit generation-neutral Agent plans

`hierarchy/agent-plan` derives readonly ordered Agent plans from the already compiled static hierarchy: mode defaults, compiled prompts and descriptions, validated `settings.json` values, and exact direct-child topology. The plans do not contain `task`, `subagent`, or a permission namespace selected for a host generation. `opencode/v1-agent` alone renders validated settings plus topology into V1 `permission.task` and V1 Agent shape. `opencode/compile-config` retains V1 collision and staging/installation behavior, including its legacy depth mutation until Phase 4. The existing `compileOpenCodeAgent` export remains compatible.

### Delegate subagent depth to OpenCode

The user manages V1 `subagent_depth` and V2 `experimental.subagent_depth` in OpenCode configuration, not through FOA. Compiled maximum depth is topology data only. The existing V1 depth mutation is legacy implementation and must be removed as part of the later behavioral migration, not misrepresented as already changed by Phase 0. Runtime depth behavior belongs to each OpenCode generation.

### Fail closed across two native registration operations

Agent ID collisions must consider built-ins, configured Agents, and other active transforms. OVA's early `agent.list()` is useful but cannot be assumed complete under arbitrary plugin/config initialization order. Host-specific V2 integration must prove effective collision visibility and prevent unintended overwrite in startup, replay, or reload; otherwise V2 setup remains inactive. Registration and permission application must not be advertised as atomic if the host cannot supply that guarantee. When safe rollback/commit is not possible, stop before exposing the V2 integration as supported; do not silently downgrade collision or authorization policy.


### Phase 2: Preflight-only V2 Agent registration boundary

`opencode/v2-agent` builds complete OVA `AgentDefinitions` from the common Agent plans and refuses built-in ID conflicts, duplicate IDs, standalone `variant` without explicit `model`, and non-canonical model references before any OVA transform is registered. Its `AgentRegistration` callback refuses collisions visible through OVA's `existingAgentIDs`; V1 continues unchanged. Permission rules are deliberately not emitted here: they are a separate OVA capability to be attached only after Phase 3 defines complete authorization.

OVA 0.4.4 obtains `existingAgentIDs` from `agent.list()` before registering a transform and uses `editor.update()` to write the planned definitions. A configured Agent or other transform introduced after that snapshot can therefore still collide and be overwritten. Neither this initial check nor a mocked transform demonstrates effective namespace atomicity. The V2 `setup` entrypoint MUST remain absent until a verified collision-safe host integration and required permission registration can be activated together. Task 2.2's effective-collision acceptance remains open; do not label this preparatory boundary as runtime support.

Version 0.0.1 records this additive feature stage; release tagging remains contingent on the Phase 5 verification rather than implying V2 support now.

### Phase 3: Complete V2 permission plans without enabling setup

`opencode/v2-permission` converts the already validated Agent-plan permission data into OVA `AgentPermissionRulesByAgent` without altering preset sources or V1 rendering. V2 `bash` becomes `shell` at this host boundary; action-form permissions use an all-action `*` rule. Pattern entries retain their input order. If `bash` and `shell` both appear in one settings object, the resulting V2 namespace collides, so planning rejects the input instead of merging ambiguous policies. Explicit `permission.task` and `permission.subagent` remain forbidden as topology-controlled namespaces.

For every Agent, append the V2 `subagent` permission group **after** source groups with `* deny` followed by exact allows for direct-child IDs only; no child means deny-all. This ordering is significant because OVA appends consumer rules after native defaults and the host chooses the last matching permission rule. Planning checks that all referenced child IDs exist and constructs registration and permission bindings together before they can reach a host transform.

Version 0.0.2 records this additional preparatory feature; tagging still awaits final real-host verification. All Phase 3 changes are preparatory. OVA's registration and permission transforms are separate, and a competing Agent can appear after an early `agent.list()` snapshot or during replay. No FOA V2 `setup` entrypoint is exported, so no partially authorized V2 namespace can become an advertised integration. The remaining Phase 3.2 host-wide collision/replay and partial-install guarantees require the actual OpenCode 2 runtime; simulated rule-order checks are not evidence of native enforcement.

### Preserve settings semantics

V1 input allowlist remains unchanged, including existing standalone `variant` support. OVA's shared `AgentModelSelection` requires an explicit model for the variant. The V2 standalone variant case remains a blocking, user-visible contract decision; no inferred model, dropped variant, or silent downgrade is approved. Similarly, provider-specific request settings and V1 permission namespaces require verified host equivalents. `task`/`subagent` and `bash`/`shell` translation occurs at the host boundary, not by rewriting preset data. The ordered rule semantics must be tested against the native host.

### No source LOC quota

Remove the total 1,200 nonblank-LOC gate, 700-1,050 recommendation, and LOC-based CI failures. Retain audits for runtime boundaries and forbidden imports. A file over 600 LOC prompts a responsibilities review; it does not require arbitrary splitting, nor does it block unrelated builds.

### Version and verification

Phase 2 updates FOA to OVA `^0.4.4` and prepares registration definitions without publicly activating V2. The audit checks that only the approved runtime dependency names exist, `@opencode-ai/plugin` uses `*`, and package-lock agrees with package.json. V2 support remains unclaimed until real-host tests verify Agent visibility, permissions, delegations, depth, inference cancellation, reload, and V1 regressions. Do not treat fakes or config compile-only tests as E2E evidence.

## Decisions Not Yet Approved

- V2 semantics for a standalone `variant` without `model`.
- Whether effective Agent collision visibility and replay ordering can be guaranteed in the actual OpenCode 2 host and OVA 0.4.4.
- The exact handling of unsupported/ignored native V2 model request parameters; no silent loss is permitted.

These questions are explicit gates for later implementation, not authorization to change the settings contract.

## Rejected Alternatives

- Raise the LOC ceiling instead of removing it.
- Rebuild Task/session execution or permission evaluation inside FOA.
- Depend on a private OpenCode import or inject native configs through a compatibility shim.
- Automatically set global `subagent_depth` on either generation.
- Declare V2 supported after plugin load alone.
