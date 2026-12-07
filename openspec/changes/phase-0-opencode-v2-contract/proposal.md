## Why

The completed Phase A-J implementation supports OpenCode v1 but not OpenCode v2. OVA 0.4.4 now provides V2 Agent registration and permission capabilities, allowing FOA to begin V2 adaptation without implementing a Task runtime. The former aggregate 1,200 nonblank-LOC release ceiling is incompatible with responsible separation of V1/V2 adapters and has been explicitly revoked.

## What Changes

- Archive the completed Phase J change without rewriting its historical requirements.
- Replace the former aggregate LOC rule with maintainability/responsibility review, never a line-count build failure.
- Refresh the enduring OpenSpec contracts and configuration to express the approved V1/V2 architecture and host-owned depth setting.
- Require V2 to use OVA for Agent registration, ordered permissions, request gating and events; FOA remains the static compiler and policy owner.
- Define fail-closed collision, permission, and host verification gates without treating plugin-load success as runtime compatibility.
- Leave unknown host-specific semantics explicit and unresolved instead of inventing new behavior, notably standalone `variant` with no `model`.
- Align the release audit with the approved dependency package *names* and manifest/lock version consistency, without pinning the retired OVA version in the audit.

## Scope

Phase 0 changes OpenSpec and repository audit rules only; it does not announce or implement V2 support. The existing V1 runtime behavior, including the old depth mutation until its migration phase, remains unchanged by this documentation/audit patch. Dependency upgrade, V2 adapter implementation, behavior changes, and real-host E2E are deferred to Phases 1-5.

## Capabilities

### Modified Capabilities

- `project-boundary`
- `plugin-options-path`
- `hierarchy-source-loader`
- `opencode-config-activation`
- `standard-task-contract`
- `inference-parallel-policy`
- `final-audit` (promoted from completed Phase J into an enduring specification)

### Unchanged Capabilities

- `child-order`, `static-prompt-compiler`, `cutover-boundary`: generation-neutral semantics remain unchanged.

## Phase 6 — Preset selection contract amendment

Extend the sole active V2 change rather than rewriting the archived A–J history or declaring Phase 5 native gates complete. The approved direction is to reuse the existing global FOA directory, expose `/preset` through OVA, save only a next-startup preset choice, and let the user restart the service. A new narrow `config.json` contract supersedes the old plugin-options-only ingress for preset selection; `parallel` remains a plugin option. Existing plugin `preset` remains a fallback when no selection file exists. The file takes precedence when present, so a successful command is not defeated by a previously configured option. No host storage, automatic restart/reload, live registration, session binding or legacy runtime restoration is in scope. The filename/schema and precedence are the proposed concrete contract for review. This amendment updates specifications only; implementation, audits, dependency upgrade and native verification are subsequent tasks. `cutover-boundary` is modified only to clarify this new exception.
