## Context

The canonical design explicitly delegates runtime subagent behavior to OpenCode 1.18.25. Recreating a Task simulator inside FOA tests would test FOA's imitation rather than the host contract and would reintroduce the architecture Phase G is meant to exclude.

## Decision

Phase G uses two complementary checks:

1. A normal `npm test` boundary test verifies FOA production source still contains no custom delegation/Task runtime surface.
2. A separate `contract:opencode` verifier reads an actual OpenCode 1.18.25 source checkout and asserts the concrete host-side contract evidence in `task.ts`, `registry.ts`, and `agent.ts`.

The OpenCode source verifier is intentionally not part of `npm run check`, because FOA's package checkout does not contain the OpenCode monorepo. It fails unless the supplied checkout identifies itself as exactly version `1.18.25`.

## Non-goals

- Do not mock or simulate OpenCode Task lifecycle inside FOA.
- Do not import OpenCode private modules at runtime.
- Do not vendor OpenCode source into FOA.
- Do not add custom `delegate` or `delegate_parallel` tools.
- Do not implement child Session creation, `task_id` recovery, cancellation, background execution, or Task result parsing.
