## Architecture

Dependency maintenance note: the historical integration below targeted OVA 0.4.4. The current manifest targets `^0.5.4` because 0.4.4 is unavailable on the public registry. The published adapter must pass the existing build, tests, and native verification gates; this update does not change FOA semantics or establish compatibility by itself.

### Preserve a single hierarchy compiler

FOA keeps filesystem parsing, `order.json`, prompts, topology, collision policy, and inference limiter as consumer-owned pure/static behavior. Host-specific output is isolated at the boundary: V1 retains its established public `config` route until parity is verified; V2 uses OVA 0.4.4 `agentRegistration` and `agentPermissionRules`, with `modelRequestGate`, `toolBeforeExecution`, `hostEventDelivery`, and lifecycle capabilities where configured. No independent Task runtime or delegation tool is added.

### Phase 1: Explicit generation-neutral Agent plans

`hierarchy/agent-plan` derives readonly ordered Agent plans from the already compiled static hierarchy: mode defaults, compiled prompts and descriptions, validated `settings.json` values, and exact direct-child topology. The plans do not contain `task`, `subagent`, or a permission namespace selected for a host generation. `opencode/v1-agent` alone renders validated settings plus topology into V1 `permission.task` and V1 Agent shape. `opencode/compile-config` retains V1 collision and staged installation behavior; Phase 4 removed its legacy depth mutation. The existing `compileOpenCodeAgent` export remains compatible.

### Delegate subagent depth to OpenCode

The user manages V1 `subagent_depth` and V2 `experimental.subagent_depth` in OpenCode configuration, not through FOA. Compiled maximum depth is topology data only. Phase 4 removed the legacy V1 depth mutation; the V1 config plan and installer now modify only the Agent map. Runtime depth behavior belongs to each OpenCode generation.

### Responsibility for cross-plugin registration

FOA validates its complete hierarchy, rejects built-in IDs and Agent ID collisions observable via OVA's initial native list, installs registration before ordered permissions, then audits the resulting state and rolls back on detected mismatch. OpenCode owns the ordering, replay, and arbitration of independent plugin transforms; FOA does not guarantee exclusive namespace ownership against agents inserted between OVA's list and transform or overwritten after its audit. This limitation is documented rather than hidden or treated as a FOA release blocker. Internal setup/permission failures remain fail-closed for FOA.


### Phase 2: Preflight-only V2 Agent registration boundary

`opencode/v2-agent` builds complete OVA `AgentDefinitions` from the common Agent plans and refuses built-in ID conflicts, duplicate IDs, standalone `variant` without explicit `model`, and non-canonical model references before any OVA transform is registered. Its `AgentRegistration` callback refuses collisions visible through OVA's `existingAgentIDs`; V1 continues unchanged. Permission rules are deliberately not emitted here: they are a separate OVA capability to be attached only after Phase 3 defines complete authorization.

OVA 0.4.4 obtains `existingAgentIDs` from `agent.list()` before registering a transform and uses `editor.update()` to write the planned definitions. A configured Agent or other transform introduced after that snapshot can therefore still collide and be overwritten. Neither this initial check nor a mocked transform demonstrates effective namespace atomicity. The V2 `setup` entrypoint is exported in Phase 5 following explicit approval of OpenCode ownership of cross-plugin races. Snapshot-only preflight does not establish exclusive ownership.

Version 0.0.1 records this additive feature stage; release tagging remains contingent on the Phase 5 verification rather than implying V2 support now.

### Phase 3: Complete V2 permission plans

`opencode/v2-permission` converts the already validated Agent-plan permission data into OVA `AgentPermissionRulesByAgent` without altering preset sources or V1 rendering. V2 `bash` becomes `shell` at this host boundary; action-form permissions use an all-action `*` rule. Pattern entries retain their input order. If `bash` and `shell` both appear in one settings object, the resulting V2 namespace collides, so planning rejects the input instead of merging ambiguous policies. Explicit `permission.task` and `permission.subagent` remain forbidden as topology-controlled namespaces.

For every Agent, append the V2 `subagent` permission group **after** source groups with `* deny` followed by exact allows for direct-child IDs only; no child means deny-all. This ordering is significant because OVA appends consumer rules after native defaults and the host chooses the last matching permission rule. Planning checks that all referenced child IDs exist and constructs registration and permission bindings together before they can reach a host transform.

Version 0.0.2 records this additional preparatory feature; tagging still awaits final real-host verification. All Phase 3 changes are preparatory. OVA's registration and permission transforms are separate, and a competing Agent can appear after an early `agent.list()` snapshot or during replay. Phase 5 exports V2 `setup`; FOA keeps its staged permission application, activation gate and rollback. OpenCode owns host-wide replay and visibility outside the FOA lifecycle.

### Phase 4: Prepared V2 setup and host-owned depth

`opencode/v2-plugin` compiles the same selected preset and prepares the complete Agent and permission bindings before requesting OVA registration. `prepareV2Setup()` coordinates OVA `serverLifecycle`, `agentRegistration`, `agentPermissionRules` and, only when `parallel` is configured, `modelRequestGate`, `toolBeforeExecution`, and `hostEventDelivery`. An activation gate opens only after OVA setup succeeds; teardown closes the gate before OVA disposal. If setup fails, the gate remains closed and the limiter is disposed even if OVA did not reach its lifecycle ownership step. No custom Task runtime or additional concurrency policy is introduced.

Phase 4 initially kept only the V1 `server` entrypoint; Phase 5 adds the V2 `setup` field without changing V1 `server` behavior. Mock Agent/editor and hook tests demonstrate composition and rollback behavior for the mocked host, but they cannot prove real-host collision visibility, replay ordering, or model-setting parity. These require native Phase 5 verification before claiming full E2E parity. V1's config hook no longer touches `subagent_depth`, whether the field is absent, lower, or higher than the compiled hierarchy's depth.

Version 0.0.3 identifies the Phase 4 preparatory integration. Do not tag it as verified OpenCode 2 runtime support until real-host E2E passes.

### Preserve settings semantics

V1 input allowlist remains unchanged, including existing standalone `variant` support. OVA's shared `AgentModelSelection` requires an explicit model for the variant. The V2 standalone variant case remains a blocking, user-visible contract decision; no inferred model, dropped variant, or silent downgrade is approved. Similarly, provider-specific request settings and V1 permission namespaces require verified host equivalents. `task`/`subagent` and `bash`/`shell` translation occurs at the host boundary, not by rewriting preset data. The ordered rule semantics must be tested against the native host.

### No source LOC quota

Remove the total 1,200 nonblank-LOC gate, 700-1,050 recommendation, and LOC-based CI failures. Retain audits for runtime boundaries and forbidden imports. A file over 600 LOC prompts a responsibilities review; it does not require arbitrary splitting, nor does it block unrelated builds.

### Version and verification

Phase 2 updates FOA to OVA `^0.4.4` and prepares registration definitions without publicly activating V2. The audit checks that only the approved runtime dependency names exist, `@opencode-ai/plugin` uses `*`, and package-lock agrees with package.json. V2 support remains unclaimed until real-host tests verify Agent visibility, permissions, delegations, depth, inference cancellation, reload, and V1 regressions. Do not treat fakes or config compile-only tests as E2E evidence.

### Phase 5: Observable V2 activation verification and release gate

`opencode/v2-activation-audit` reads the V2 Promise Agent list after OVA setup and before the inference gate opens. It requires the compiled FOA Agent IDs, selected fields, explicit request settings, and the exact ordered permission suffix after filtering to FOA permission namespaces and wildcard actions. Host rules for unrelated actions may occur after FOA rules without changing their last-match decisions; later rules that match an FOA action, including wildcard actions, remain an audit failure. Extra metadata on a rule does not change its `action`, `resource`, or `effect` comparison. Audit failure disposes the successful OVA setup, leaving FOA inactive; a cleanup failure is reported together with the original failure. The check is read-only and does not reimplement permission enforcement.

This is **not** proof of collision ownership or authorization stability. OVA 0.4.4 acquires its `existingAgentIDs` snapshot before registering an Agent transform, and subsequently installs another transform for permission rules. A colliding Agent introduced between that snapshot and the registration transform can still be overwritten. A later independent transform may replace the FOA Agent or append a permissive rule after the audit. The current public OpenCode 2 transform contract allows replay in registration order and does not promise FOA exclusive namespace ownership. OpenCode owns cross-plugin arbitration; FOA publishes `setup` without claiming exclusive Agent ownership. Tasks 5.1 and 5.3 still require native verification.

The native reload probe must wait for the host to reactivate plugins after `location.reload`, since a successful reload HTTP response can precede plugin-generation readiness. Only temporarily absent or inactive plugins, and a registry still showing the previous generation, are retried for a bounded period; a failed plugin setup, an Agent/permission mismatch that persists past the interval, or a permanently missing plugin remains an explicit failure. The isolated probe changes its fixture's root prompt before reloading so a stale generation cannot pass; the manual probe cannot change the user's preset and says so.

Native OpenCode 1/2 E2E, host configuration ordering, conflict on reload, delegation/depth, model-setting parity, and cleanup still require the **actual binaries**. `docs/opencode-v2-phase5-verification.md` records the precise acceptance criteria and source links. Version `0.0.5` exports V2 `setup` and introduces a native HTTP API Agent/reload probe; release tagging remains blocked pending native E2E evidence.

## Decisions Not Yet Approved

- V2 semantics for a standalone `variant` without `model`.
- The exact handling of unsupported/ignored native V2 model request parameters; no silent loss is permitted.

These questions are explicit gates for later implementation, not authorization to change the settings contract.

## Rejected Alternatives

- Raise the LOC ceiling instead of removing it.
- Rebuild Task/session execution or permission evaluation inside FOA.
- Depend on a private OpenCode import or inject native configs through a compatibility shim.
- Automatically set global `subagent_depth` on either generation.
- Declare V2 supported after plugin load alone.

## Phase 6: Next-startup preset selection

The global file is `<OpenCode global config>/folder-oriented-agents/config.json`, with content `{"preset":"coding"}`. The existing global path resolver remains the only path authority. The FOA root is already used for `presets/`; this is not a new project configuration mechanism. Validate options even when the file overrides `preset`; use file > explicit option > `default`, and never hide a malformed existing file by fallback. No automatic migration/write at startup. `parallel` remains entirely in plugin options. The file is shared by both generations using the same root; this is deliberately global, not a session preference.

The V2 TUI entrypoint uses OVA's verified app-slot TUI adapter and Promise-compatible server RPC, with FOA-specific listing and save decisions owned by the server. Display active and saved selections distinctly; never accept a path from the TUI. Use a read-only preflight of the existing compiler (separate order planning from order writes, since the current loader reconciles `order.json` during load). Host collision checks at actual startup are still required; the live registry includes the outgoing preset and cannot establish what will be registered in a fresh service. No special V1 TUI behavior is inferred.

Save only the selection file using the existing atomic-write pattern and a root-scoped concurrency strategy. A successful save is not a guarantee of future activation. No FOA-driven location reload or service restart; independent host reinitialization uses normal startup semantics. Running services keep the original immutable plan, including its limiter bindings. Existing Session references after restart are a host responsibility, and users must control service restart timing.

The current final audit explicitly forbids `config.json` and permits only the OVA root runtime import. Implementation must narrow the file exception to the dedicated selection module and permit the public OVA TUI subpath without relaxing any legacy runtime/private import restrictions. Historical Version 3 documentation and archived changes remain untouched. The existing native registry/reload probe remains a separate test, not a production reload mechanism.
