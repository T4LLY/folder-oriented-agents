## Context

Phase F is the final static configuration boundary before standard OpenCode Task behavior can be integration-tested in Phase G. The canonical contract requires FOA to own only the static data derived from filesystem topology while OpenCode continues to own permission evaluation, Agent runtime semantics, Task/Session lifecycle, model resolution, and execution.

OpenCode 1.18.25 exposes a public plugin `config` hook that receives the live merged config. The generated SDK config type in that release lags the core config for `subagent_depth`, and its generated Agent permission type is narrower than the v1.18.25 core `ConfigPermissionV1` schema. Phase F keeps these mismatches isolated at the public hook boundary instead of cloning private/core config types.

## Goals / Non-Goals

**Goals:**
- Compile immutable Phase E Agents into minimal OpenCode Agent config entries.
- Make direct-child topology the sole source of `permission.task`.
- Preserve non-task settings permission and known settings values.
- Reject all Agent identity collisions before mutating host config.
- Never lower an existing OpenCode `subagent_depth`.
- Prevent partial FOA activation when Stage B fails.
- Keep all Phase F planning testable as pure in-memory work.

**Non-Goals:**
- Evaluate permissions or decide runtime Task authorization.
- Create child Sessions, resume Tasks, or track Task ancestry.
- Implement custom delegation, Task catalog, cancellation, timeout, or background execution.
- Add inference/resource hooks before Phase H.
- Re-run or copy the complete OpenCode config normalizer.

## Decisions

### Decision: Build a complete in-memory config plan before mutation

`planOpenCodeConfig()` checks built-in/user Agent collisions, compiles all FOA Agent entries, and calculates the merged depth without mutating its input. `installOpenCodeConfig()` applies only that successful plan. Existing `config.agent` is copied into a new map rather than modified in place.

This is the Phase F meaning of atomicity: no validation or compilation failure can leave a prefix of FOA Agents installed.

### Decision: Generated task permission is topology-only

For every Agent, Phase F creates a task rule beginning with `{"*":"deny"}` and appends `childId: "allow"` for that Agent's direct children. Grandchildren and siblings are absent. Any user-supplied `settings.permission.task` has already been rejected in Phase C.

### Decision: Preserve permission while performing only the required action normalization

OpenCode core accepts Agent permission as either one action or an object. Because the plugin config hook mutates config after normal config parsing, action-form permission must be converted to `{"*": action}` before Phase F can add its generated `task` property. Object-form permission is cloned and otherwise preserved. No broader permission precedence/evaluation logic is copied.

### Decision: Isolate OpenCode 1.18.25 type drift

The public hook input type is derived from `Hooks["config"]`. A tiny intersection adds `subagent_depth?: number`, which exists in OpenCode v1.18.25 core/task behavior but not in that release's generated SDK `Config` type. The generated SDK Agent permission type is also narrower than the core v1.18.25 schema, so the final assignment cast is restricted to the public hook boundary. No private OpenCode type is imported and no broad FOA `OpenCodeConfigLike` is created.

### Decision: Activation gate remains plugin-local

The plugin creates `active = false` before startup preflight. Stage B config handling resets it to false before installation, sets it true only after `installOpenCodeConfig()` succeeds, and leaves it false on collision/error. Phase H will consume this same gate for resource hooks; Phase F does not pre-register those hooks.

## Rejected Alternatives

- Incrementally assigning Agents during iteration: permits partial installation before a later collision/error.
- Letting OpenCode silently override built-ins: violates FOA's exact folder-name identity contract.
- Prefixing or renaming collisions: changes Agent identity semantics.
- Rebuilding the OpenCode permission engine: expands FOA into runtime authorization.
- Keeping a custom depth scheduler: duplicates the standard Task depth guard.
- Registering placeholder resource hooks in Phase F: pre-implements Phase H and enlarges the active hook surface unnecessarily.
