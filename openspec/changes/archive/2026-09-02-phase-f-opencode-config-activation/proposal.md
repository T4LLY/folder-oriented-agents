## Why

Phase E produces immutable OpenCode-ready Agent prompt/description data, but FOA is still inert because no Agent configuration is installed into the live OpenCode config. Phase F must compile the remaining topology-owned fields, detect collisions before mutation, merge `subagent_depth`, and activate FOA only after the complete config plan succeeds.

## What Changes

- Add `src/opencode/compile-config.ts` as the pure Phase F OpenCode config compiler/installer boundary.
- Propagate validated `settings.json` fields while overriding FOA-owned `prompt`, non-root `description`, default `mode`, and generated `permission.task`.
- Normalize only action-form Agent permission to its OpenCode object form when required to merge the generated task rule; do not recreate the full OpenCode normalizer.
- Generate `permission.task` as deny-all plus allow entries for direct children only.
- Reject collisions with existing `config.agent` keys and the OpenCode 1.18.25 built-ins `build`, `plan`, `general`, `explore`, `compaction`, `title`, and `summary`.
- Compute the next `subagent_depth` as `max(existing ?? 1, hierarchy.maxDepth)` without reducing a user/OpenCode value.
- Build the complete next Agent map and depth in memory before mutating the config hook input.
- Return the public OpenCode `config` hook only after successful Stage A startup preflight, and maintain a plugin-local activation flag that becomes active only after Phase F installation succeeds.
- Archive Phase E and sync the enduring `static-prompt-compiler` capability into `openspec/specs/`.

Explicitly excluded: custom Task/delegation runtime (G remains OpenCode-owned), Task simulation, resource hooks/inference limiting (H), scheduler/persistence, and dynamic system-prompt injection.

## Capabilities

### New Capabilities

- `opencode-config-activation`: Defines topology-to-Agent-config compilation, collision policy, depth merge, atomic preflight mutation, and activation gating.

### Modified Capabilities

- None. Phase F consumes the immutable output of `static-prompt-compiler` without changing Phase E prompt semantics.

## Impact

- Adds one OpenCode config compiler module and config/activation tests.
- The plugin now returns a `config` hook after successful startup preflight instead of remaining hookless.
- No custom tool, Task wrapper, scheduler, persistence, runtime hierarchy state, or private OpenCode import is introduced.
