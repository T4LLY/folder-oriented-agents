# folder-oriented-agents

`folder-oriented-agents` (FOA) is an OpenCode plugin that compiles a filesystem Agent hierarchy into OpenCode Agent configuration. It is not an Agent runtime.

The canonical reimplementation contract is `docs/folder-oriented-agents-reimplementation-spec-ver3.md`.

## Current implementation phase

Phase I — cutover deletion gate.

The Version 3 implementation now contains only the static hierarchy/config compiler, OpenCode integration, and the optional inference-only limiter. The former custom delegation, Task state, hierarchy scheduler, persistence, Host adapter, diagnostics, runtime database, prompt composer, legacy config loader, and `p-queue` architecture are absent and guarded by `npm run audit:cutover`.

OpenCode remains the source of truth for Task/Session lifecycle, permission evaluation, child Sessions, cancellation, errors, history, recovery, and model/provider execution semantics.

## Checks

npm install
npm run check

openspec validate phase-i-cutover-deletion --strict

## OpenCode 1.18.25 contract verification

Phase G/H depend on OpenCode standard Task plus the public inference/tool/event hook surfaces. To verify the pinned host source contract against an OpenCode v1.18.25 checkout, run:

    npm run contract:opencode -- <path-to-opencode-source>

This verifier reads the actual OpenCode checkout; it does not simulate Task behavior inside FOA.
