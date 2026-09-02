# folder-oriented-agents

`folder-oriented-agents` (FOA) is an OpenCode plugin that compiles a filesystem Agent hierarchy into OpenCode Agent configuration. It is not an Agent runtime.

The canonical reimplementation contract is `docs/folder-oriented-agents-reimplementation-spec-ver3.md`.

## Current implementation phase

Phase C — Hierarchy source loader.

The package now validates the FOA-owned plugin-option envelope, derives the selected preset only from the `config` value in the OpenCode SDK `client.path.get()` response data, and loads that preset into readonly filesystem hierarchy source data with strict Agent/file/settings safety checks. `order.json` reconciliation, prompt compilation, OpenCode config mutation, and inference limiting remain deferred to their specified phases.

The project intentionally has no custom delegation tool, custom Task model, scheduler, persistence layer, Host adapter, runtime database, runtime hierarchy state, XDG/home config-path resolver, or legacy FOA runtime config loader.

## Checks

npm install
npm run check

openspec validate phase-c-hierarchy-source-loader --strict
