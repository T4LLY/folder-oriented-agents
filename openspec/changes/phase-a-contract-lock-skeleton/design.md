## Context

The canonical Version 3 specification replaces the previous implementation as the source of truth. FOA is now defined as a thin compiler from a folder hierarchy to OpenCode Agent configuration, while OpenCode owns execution, Task/Session lifecycle, permission evaluation, persistence, recovery, and logging infrastructure.

The target public contract is `@opencode-ai/plugin` 1.18.25. Phase A must prove the package can exist on that boundary without recreating any removed runtime subsystem.

## Goals / Non-Goals

**Goals:**

- Establish a buildable ESM TypeScript package with the exact OpenCode plugin dependency.
- Create only source locations permitted by the Version 3 architecture.
- Provide a valid default OpenCode plugin export with zero registered hooks/tools.
- Preserve the canonical specification in-repository and establish the OpenSpec workflow.
- Keep the initial production code small enough that later phases add behavior only where the canonical specification assigns ownership to FOA.

**Non-Goals:**

- Parse plugin options or resolve OpenCode paths.
- Load Agent folders or validate `settings.json`.
- Compile prompts or OpenCode Agent configuration.
- Implement inference limiting.
- Reintroduce custom delegation, Task/Attempt state, scheduling, persistence, Host adapters, or recovery.

## Decisions

1. **Use the public `Plugin` and `PluginInput` types only.** The default export is typed directly from `@opencode-ai/plugin`; no private OpenCode source import or cloned plugin contract is introduced.
2. **Return an empty hooks object in Phase A.** This proves the package is loadable while keeping custom tools and runtime hooks at zero until their owning phases.
3. **Keep logging direct and local.** A small helper in `src/opencode/plugin.ts` delegates to `client.app.log()`. It is not invoked until a later phase has an actual startup/config condition to report, and no logger/diagnostics subsystem is created.
4. **Keep `@opencode-ai/plugin` as the only production dependency.** Zod remains optional under the canonical dependency policy and is deferred until validation work exists. `p-queue` and SQLite dependencies are excluded.
5. **Do not create placeholder runtime modules.** `src/config/`, `src/hierarchy/`, and `src/resource/` are retained as empty phase-owned locations; `delegation/`, `task/`, `scheduler/`, `persistence/`, `host/`, and `runtime/` are absent.
6. **Store the Version 3 source document verbatim.** `docs/folder-oriented-agents-reimplementation-spec-ver3.md` is byte-identical to the supplied canonical specification.

## Risks / Trade-offs

- The plugin does no useful work yet; this is intentional and keeps later behavior attributable to explicit OpenSpec changes.
- `@opencode-ai/plugin` has transitive dependencies even though Phase A imports its types only. The package is still pinned because it is the target integration contract.
- OpenSpec CLI validation is environment-dependent; the artifacts follow the current `spec-driven` proposal/spec/design/tasks templates so the change can be validated and archived without a custom schema.
