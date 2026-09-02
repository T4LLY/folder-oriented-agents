## Context

The completed implementation is intentionally small because OpenCode owns Task/Session execution, permission evaluation, persistence, cancellation, recovery, and model/provider semantics. The final phase should therefore prevent responsibility from drifting back into FOA rather than adding another runtime layer.

## Decisions

### Treat the canonical hard ceiling as a build invariant

The final audit counts nonblank lines in `src/**/*.ts` and fails above 1,200. The recommended 700–1,050 range remains guidance; validation is not weakened merely to reduce LOC.

### Pin the production dependency surface exactly

The final audit requires the only production dependency, and the lockfile root dependency, to be `@opencode-ai/plugin@1.18.25`.

### Audit public integration boundaries, not OpenCode internals

Production source may import the public `@opencode-ai/plugin` package. Private/core source paths, other OpenCode packages, repository aliases, and package internals are rejected by the final audit.

### Reuse behavioral tests instead of duplicating them in the audit script

Windows path behavior, symlink/junction rejection, prompt byte stability, atomic config behavior, Task boundary behavior, and limiter behavior stay as executable tests. The final audit script covers repository-level invariants that unit tests do not naturally express.

### Keep the OpenCode source contract external and real

`contract:opencode` continues to inspect an actual 1.18.25 source checkout. Phase J does not vendor a source snapshot and does not simulate standard Task behavior inside FOA.

## Risks / Trade-offs

- The Windows drive-qualified path regression test runs only on Windows; non-Windows CI reports it as skipped.
- Real OpenCode contract verification requires a source checkout and is therefore separate from the offline repository-only audit.
- Regex-based forbidden-marker checks are intentionally narrow and may need updating if equivalent legacy architecture returns under a new name; the structural cutover audit remains a second defense.
