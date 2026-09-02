# folder-oriented-agents

`folder-oriented-agents` (FOA) is an OpenCode plugin that compiles a filesystem Agent hierarchy into OpenCode Agent configuration. It is not an Agent runtime.

The canonical reimplementation contract is `docs/folder-oriented-agents-reimplementation-spec-ver3.md`.

## Current implementation phase

Phase B — Plugin options / OpenCode path delegation.

The package now validates the FOA-owned `preset` and `parallel` plugin-option envelope and derives the selected preset location only from OpenCode SDK `client.path.get().config`. Filesystem hierarchy loading, prompt compilation, OpenCode config mutation, and inference limiting remain intentionally deferred to their specified phases.

The project intentionally has no custom delegation tool, custom Task model, scheduler, persistence layer, Host adapter, runtime database, runtime hierarchy state, XDG/home config-path resolver, or legacy FOA runtime config loader.

## Checks

npm install
npm run check

openspec validate phase-b-plugin-options-path-delegation --strict
