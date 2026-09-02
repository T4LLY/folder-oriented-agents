## Why

The Version 3 reimplementation deliberately starts from a thin static compiler rather than carrying the previous runtime forward. Phase I makes that cutover irreversible by verifying that legacy runtime directories, compatibility bridges, scheduler/persistence code, and their dependencies are absent.

## What Changes

- Archive the completed Phase H inference policy and sync its enduring capability spec.
- Add a deterministic cutover audit that fails when legacy runtime paths or strong legacy runtime symbols return under `src/`.
- Reject `p-queue` and SQLite-related dependencies from both the package manifest and lockfile.
- Keep the production surface limited to config, hierarchy, OpenCode integration, and the small inference limiter.
- Remove transient phase wording from the startup preflight log without changing behavior.

## Capabilities

### New Capabilities

- `cutover-boundary`: Defines the legacy runtime/dependency surface that MUST remain absent after the Version 3 cutover.

### Modified Capabilities

- None. Phase I does not change hierarchy, Task, prompt, config, or inference semantics.

## Impact

- Adds one audit script and one audit-focused test file.
- Adds no production runtime subsystem and no production dependency.
- `npm run check` now includes the cutover audit.
