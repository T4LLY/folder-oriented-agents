## 1. OpenSpec Phase Transition

- [x] 1.1 Archive the Phase F change.
- [x] 1.2 Sync the enduring Phase F `opencode-config-activation` capability into `openspec/specs/`.
- [x] 1.3 Add the Phase G proposal, design, tasks, and `standard-task-contract` delta spec.

## 2. OpenCode Standard Task Contract

- [x] 2.1 Verify target source version is exactly OpenCode 1.18.25.
- [x] 2.2 Verify standard Task owns ancestry depth and `subagent_depth` enforcement.
- [x] 2.3 Verify standard Task asks `permission.task` for `subagent_type` and resolves the Agent.
- [x] 2.4 Verify standard Task owns `task_id` resume and child Session `parentID` creation.
- [x] 2.5 Verify standard Task owns child permission, model/variant inheritance, error propagation, cancellation, and background execution.
- [x] 2.6 Verify standard Task catalog uses Agent mode, `permission.task`, lexical Agent ordering, and Agent descriptions.
- [x] 2.7 Verify Agent runtime consumes the config fields compiled by FOA.

## 3. FOA Runtime Boundary

- [x] 3.1 Add no production Task/delegation implementation.
- [x] 3.2 Add a source-tree test forbidding custom delegation/Task/scheduler/persistence/host runtime directories and legacy runtime symbols.
- [x] 3.3 Verify the plugin does not expose a custom tool surface.

## 4. Verification

- [x] 4.1 Run TypeScript typechecking and Node tests.
- [ ] 4.2 Run `npm run contract:opencode -- <OpenCode-v1.18.25-source-root>` against the user's actual OpenCode 1.18.25 checkout.
- [ ] 4.3 Verify `openspec validate phase-g-standard-task-contract --strict` in an environment with the OpenSpec CLI.
