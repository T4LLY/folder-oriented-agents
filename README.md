# folder-oriented-agents

`folder-oriented-agents` (FOA) is an OpenCode plugin that compiles a filesystem Agent hierarchy into OpenCode Agent configuration. It is not an Agent runtime.

The current normative contracts are in `openspec/specs/`; `docs/folder-oriented-agents-reimplementation-spec-ver3.md` and archived changes document the completed V1 reimplementation.

## OpenCode compatibility

OpenCode v1 is supported. **OpenCode v2 is not supported yet.**

The optional inference limiter is wired through `@t4lly/opencode-version-adapter` for the shared model-request, before-tool, host-event, and lifecycle capabilities. FOA config activation remains on the public V1 `config` hook. The host alone owns `subagent_depth` (V1) and `experimental.subagent_depth` (V2); FOA does not set either. The private V2 setup path is assembled and mock-tested, but deliberately not exported until the real-host collision/replay guarantees are verified.

## Current implementation phase

Phase 5 (verification blocked) — V2 Agent registration, ordered permissions, and optional inference gating are composed through OVA 0.4.4. An effective-state audit now rejects changed Agent fields/permission suffixes and rolls back on failure. The V2 loader `setup` **remains disabled**: OVA’s early collision snapshot and separate Agent/permission transforms cannot prove namespace ownership under intervening or later host transforms. The local test suite is not a substitute for native V1/V2 E2E. See `docs/opencode-v2-phase5-verification.md` and `openspec/changes/phase-0-opencode-v2-contract/`.

The Version 3 production implementation contains only plugin/config validation, filesystem hierarchy compilation, OpenCode config integration, and the optional inference-only limiter. Former custom delegation, Task state, hierarchy scheduling, persistence, Host adapters, diagnostics, runtime databases, dynamic hierarchy prompt injection, legacy config loading, and `p-queue` are intentionally absent.

OpenCode remains the source of truth for Task/Session lifecycle, permission evaluation, child Sessions, cancellation, errors, history, recovery, and model/provider execution semantics.

## Checks

npm install
npm run check

`npm run check` runs TypeScript typechecking, the complete Node test suite, the Phase I cutover audit, and the Phase J final audit. The final audit enforces the approved host/adapter dependency names, package/lock consistency, private-import boundary, and forbidden runtime markers. The former 1,200-LOC hard ceiling has been removed.

openspec validate phase-0-opencode-v2-contract --type change --strict

OpenCode 2 native verification and its release blockers are recorded in `docs/opencode-v2-phase5-verification.md`. No V2 support or release tag should be claimed while any blocking item remains open.

## OpenCode 1.18.25 contract verification

Phase G/H/J depend on OpenCode standard Task plus the public inference/tool/event hook surfaces. To verify the pinned host source contract against an OpenCode v1.18.25 checkout, run:

    npm run contract:opencode -- <path-to-opencode-source>

This verifier reads the actual OpenCode checkout; it does not simulate Task behavior inside FOA.
