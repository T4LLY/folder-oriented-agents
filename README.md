# folder-oriented-agents

`folder-oriented-agents` (FOA) is an OpenCode plugin that compiles a filesystem Agent hierarchy into OpenCode Agent configuration. It is not an Agent runtime.

The canonical reimplementation contract is `docs/folder-oriented-agents-reimplementation-spec-ver3.md`.

## Current implementation phase

Phase A — Contract lock / skeleton.

The package currently exposes a loadable OpenCode plugin entrypoint and the minimal error type only. Configuration parsing, hierarchy loading, prompt compilation, OpenCode config mutation, and inference limiting are intentionally deferred to their specified phases.

The project intentionally has no custom delegation tool, custom Task model, scheduler, persistence layer, Host adapter, runtime database, or runtime hierarchy state.

## Checks

npm install
npm run check
