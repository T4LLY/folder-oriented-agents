# folder-oriented-agents

`folder-oriented-agents` (FOA) is an OpenCode plugin that compiles a filesystem Agent hierarchy into OpenCode Agent configuration. It is not an Agent runtime.

The current normative contracts are in `openspec/specs/`; `docs/folder-oriented-agents-reimplementation-spec-ver3.md` and archived changes document the completed V1 reimplementation.

## OpenCode compatibility

OpenCode v1 retains its `server` entrypoint; OpenCode v2 now loads `setup` through OVA 0.4.4. Native V2 verification remains required before declaring E2E compatibility.

The optional inference limiter is wired through `@t4lly/opencode-version-adapter` for the shared model-request, before-tool, host-event, and lifecycle capabilities. FOA config activation remains on the public V1 `config` hook. The host alone owns `subagent_depth` (V1) and `experimental.subagent_depth` (V2); FOA does not set either. The V2 `setup` entrypoint is exported; OpenCode owns cross-plugin transform scheduling and namespace arbitration.

## Current implementation phase

Phase 5 (V2 activation exported; native E2E pending) — V2 Agent registration, ordered permissions, and optional inference gating use OVA 0.4.4. FOA rejects collisions visible during its preflight and audits the effective Agent definitions after setup, rolling back on mismatch. OpenCode owns concurrent cross-plugin registration, later transforms and reload ordering. FOA does not claim atomic host-wide Agent ownership. See `docs/opencode-v2-phase5-verification.md`.

The Version 3 production implementation contains only plugin/config validation, filesystem hierarchy compilation, OpenCode config integration, and the optional inference-only limiter. Former custom delegation, Task state, hierarchy scheduling, persistence, Host adapters, diagnostics, runtime databases, dynamic hierarchy prompt injection, legacy config loading, and `p-queue` are intentionally absent.

OpenCode remains the source of truth for Task/Session lifecycle, permission evaluation, child Sessions, cancellation, errors, history, recovery, and model/provider execution semantics.

## Checks

npm install
npm run check

`npm run check` runs TypeScript typechecking, the complete Node test suite, the Phase I cutover audit, and the Phase J final audit. The final audit enforces the approved host/adapter dependency names, package/lock consistency, private-import boundary, and forbidden runtime markers. The former 1,200-LOC hard ceiling has been removed.

openspec validate phase-0-opencode-v2-contract --type change --strict

OpenCode 2 native verification is documented in `docs/opencode-v2-phase5-verification.md`. With the plugin installed on a running V2 server, run `npm run probe:opencode-v2 -- --url http://127.0.0.1:4096`; append `--reload` to additionally verify a **real host configuration reload** (this interrupts live pending forms/permissions). This probe verifies active plugin status, the host Agent registry and ordered permissions, not live model inference. Do not tag as fully native-verified until the remaining E2E cases pass.

## OpenCode 1.18.25 contract verification

Phase G/H/J depend on OpenCode standard Task plus the public inference/tool/event hook surfaces. To verify the pinned host source contract against an OpenCode v1.18.25 checkout, run:

    npm run contract:opencode -- <path-to-opencode-source>

This verifier reads the actual OpenCode checkout; it does not simulate Task behavior inside FOA.
