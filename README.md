# folder-oriented-agents

`folder-oriented-agents` (FOA) is an OpenCode plugin that compiles a filesystem Agent hierarchy into OpenCode Agent configuration. It is not an Agent runtime.

The canonical reimplementation contract is `docs/folder-oriented-agents-reimplementation-spec-ver3.md`.

## Current implementation phase

Phase H — inference parallel policy.

The package validates and loads the selected filesystem hierarchy, reconciles persistent child ordering, compiles byte-stable static prompts, atomically installs FOA Agent entries through the public OpenCode `config` hook, and optionally limits concurrent provider/model inference when `parallel` is configured. The limiter is a small keyed FIFO gate acquired from `chat.params` and released before tool execution, with Session-event cleanup fallbacks. OpenCode still owns Task/Session lifecycle, tool execution, runtime permission evaluation, cancellation, errors, history, and recovery.

The project intentionally has no custom delegation tool, custom Task model, hierarchy scheduler, persistence layer, Host adapter, runtime database, runtime hierarchy state, XDG/home config-path resolver, or legacy FOA runtime config loader.

## Checks

npm install
npm run check

openspec validate phase-h-inference-parallel-policy --strict

## OpenCode 1.18.25 contract verification

Phase G/H depend on OpenCode standard Task plus the public inference/tool/event hook surfaces. To verify the pinned host source contract against an OpenCode v1.18.25 checkout, run:

    npm run contract:opencode -- <path-to-opencode-source>

This verifier reads the actual OpenCode checkout; it does not simulate Task behavior inside FOA.
