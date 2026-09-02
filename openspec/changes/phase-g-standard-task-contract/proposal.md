## Why

Phase F installs FOA hierarchy data into OpenCode Agent configuration. Phase G must lock the next architectural boundary: delegation, child Session lifecycle, resume, cancellation, errors, background execution, and Task catalog behavior remain owned by OpenCode 1.18.25 standard `task`, not by FOA runtime code.

## What Changes

- Add a source-contract verifier that runs against an actual OpenCode source checkout whose `packages/opencode/package.json` version is exactly `1.18.25`.
- Verify the target `task.ts` owns depth enforcement, `permission.task` authorization, Agent lookup, `task_id` resume, child Session creation/`parentID`, model/variant inheritance, error propagation, foreground cancellation, and background execution.
- Verify `registry.ts` builds the standard Task catalog from non-primary Agents, filters it through `Permission.evaluate("task", agentName, ...)`, sorts Agent names lexically, and uses Agent descriptions.
- Verify `agent.ts` consumes the `config.agent` fields compiled by FOA.
- Add a local boundary test that forbids FOA custom delegation/Task/scheduler/persistence/host runtime surfaces.
- Archive Phase F and sync the enduring `opencode-config-activation` capability into `openspec/specs/`.

No production Task/delegation code is added in Phase G.

## Capabilities

### New Capabilities

- `standard-task-contract`: Defines FOA's dependency on OpenCode 1.18.25 standard Task and the source-contract verification needed to prevent accidental runtime reimplementation.

### Modified Capabilities

- None. Phase G verifies how OpenCode consumes Phase F output without changing the Phase F config contract.

## Impact

- Adds one development-only source contract verifier and boundary tests.
- Adds no runtime dependency and no production source module.
- `npm run check` remains self-contained; `npm run contract:opencode -- <source-root>` performs the real OpenCode source checkout verification.
