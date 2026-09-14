## Context

The completed implementation is intentionally small because OpenCode owns Task/Session execution, permission evaluation, persistence, cancellation, recovery, and model/provider semantics. The final phase should therefore prevent responsibility from drifting back into FOA rather than adding another runtime layer.

## Decisions

### Treat the canonical hard ceiling as a build invariant

The final audit counts nonblank lines in `src/**/*.ts` and fails above 1,200. The recommended 700–1,050 range remains guidance; validation is not weakened merely to reduce LOC.

### Keep the production dependency surface explicit but version-agnostic

The final audit requires the only production dependency, and the lockfile root dependency specifier, to be `@opencode-ai/plugin@*`; the lockfile-resolved package version is a reproducibility snapshot, not a compatibility target.

### Keep Agent settings JSONC self-contained

Agent settings resolution prefers `settings.jsonc` over `settings.json` and never merges or falls back after selection. `settings.json` remains strict JSON. `settings.jsonc` removes only JSONC comments and trailing commas outside strings, then delegates structural parsing to `JSON.parse`. This keeps the plugin artifact self-contained and preserves the final-audit invariant that `@opencode-ai/plugin@*` is the only production dependency.

Rejected alternative: adding `jsonc-parser` as a production dependency. Local OpenCode plugin loading must not depend on the host resolving a new runtime package from the FOA repository.

### Audit public integration boundaries, not OpenCode internals

Production source may import the public `@opencode-ai/plugin` package. Private/core source paths, other OpenCode packages, repository aliases, and package internals are rejected by the final audit.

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
