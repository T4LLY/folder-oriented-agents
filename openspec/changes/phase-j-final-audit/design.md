## Context

The completed implementation is intentionally small because OpenCode owns Task/Session execution, permission evaluation, persistence, cancellation, recovery, and model/provider semantics. The final phase should therefore prevent responsibility from drifting back into FOA rather than adding another runtime layer.

## Decisions

### Treat the canonical hard ceiling as a build invariant

The final audit counts nonblank lines in `src/**/*.ts` and fails above 1,200. The recommended 700–1,050 range remains guidance; validation is not weakened merely to reduce LOC.

### Keep the production dependency surface explicit and narrow

The final audit requires exactly `@opencode-ai/plugin@*` plus `@t4lly/opencode-version-adapter@^0.1.0` in the manifest and lockfile root. The public plugin package remains the v1 host contract; the version adapter is the only approved runtime compatibility layer.

### Keep Agent settings JSONC self-contained

Agent settings resolution prefers `settings.jsonc` over `settings.json` and never merges or falls back after selection. `settings.json` remains strict JSON. `settings.jsonc` removes only JSONC comments and trailing commas outside strings, then delegates structural parsing to `JSON.parse`. This keeps JSONC parsing self-contained and does not add another production dependency beyond the approved host/adapter pair.

Rejected alternative: adding `jsonc-parser` as a production dependency. The only added runtime package is the dedicated OpenCode version adapter.

### Audit public integration boundaries, not OpenCode internals

Production source may import the public `@opencode-ai/plugin` package and `@t4lly/opencode-version-adapter`. Private/core source paths, other OpenCode packages, repository aliases, and package internals are rejected by the final audit.

The adapter is used only for semantics it can preserve exactly. The inference limiter maps model-request admission, before-tool release, host-event fallback, and lifecycle cleanup through the shared capability surface. FOA config activation remains on the v1 public `config` hook because the current shared registration contract cannot represent every accepted FOA config shape, including standalone `variant`, and OpenCode v2.0.3 exposes no supported `subagent_depth` capability. FOA therefore does not export a v2 `setup` entrypoint yet.

### Keep startup config-path resolution synchronous

The current public `PluginInput` does not expose the global config root as a synchronous field, while `client.path.get()` re-enters an instance-scoped route during the same instance initialization that is waiting for the plugin to finish. `src/config/preset.ts` therefore mirrors only OpenCode `Global.Path.config` (`XDG_CONFIG_HOME` or `homedir()/.config`, then `opencode`). The final audit confines this exception to that module and rejects startup `client.path.get()` so the plugin cannot regress to the load deadlock.

### Reuse behavioral tests instead of duplicating them in the audit script

Windows path behavior, symlink/junction rejection, prompt byte stability, built-artifact runtime import isolation, atomic config behavior, Task boundary behavior, and limiter behavior stay as executable tests. The final audit script covers repository-level invariants that unit tests do not naturally express.

### Keep the OpenCode source contract external and real

`contract:opencode` continues to inspect an actual OpenCode source checkout without an exact-version gate. Phase J does not vendor a source snapshot and does not simulate standard Task behavior inside FOA.

## Risks / Trade-offs

- The Windows drive-qualified path regression test runs only on Windows; non-Windows CI reports it as skipped.
- Real OpenCode contract verification requires a source checkout and is therefore separate from the offline repository-only audit.
- Regex-based forbidden-marker checks are intentionally narrow and may need updating if equivalent legacy architecture returns under a new name; the structural cutover audit remains a second defense.
