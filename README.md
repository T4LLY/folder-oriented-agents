# folder-oriented-agents

`folder-oriented-agents` (FOA) is an OpenCode plugin that compiles a filesystem Agent hierarchy into OpenCode Agent configuration. It is not an Agent runtime.

The canonical reimplementation contract is `docs/folder-oriented-agents-reimplementation-spec-ver3.md`.

## Current implementation phase

Phase F — OpenCode config compiler / activation.

The package now validates and loads the selected filesystem hierarchy, reconciles persistent child ordering, compiles byte-stable static prompts, and atomically plans/installs FOA Agent entries through the public OpenCode `config` hook. Direct-child topology generates `permission.task`, Agent collisions fail closed, and `subagent_depth` is raised only as needed. OpenCode still owns Task/Session lifecycle and runtime permission evaluation.

The project intentionally has no custom delegation tool, custom Task model, scheduler, persistence layer, Host adapter, runtime database, runtime hierarchy state, XDG/home config-path resolver, or legacy FOA runtime config loader.

## Checks

npm install
npm run check

openspec validate phase-f-opencode-config-activation --strict

## OpenCode 1.18.25 contract verification

Phase G keeps delegation runtime inside OpenCode standard `task`. To verify the pinned host source contract against an OpenCode v1.18.25 checkout, run:

    npm run contract:opencode -- <path-to-opencode-source>

This verifier reads the actual OpenCode checkout; it does not simulate Task behavior inside FOA.
