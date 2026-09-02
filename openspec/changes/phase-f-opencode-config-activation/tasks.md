## 1. OpenSpec Phase Transition

- [x] 1.1 Archive the Phase E change.
- [x] 1.2 Sync the enduring Phase E `static-prompt-compiler` capability into `openspec/specs/`.
- [x] 1.3 Add the Phase F proposal, design, tasks, and `opencode-config-activation` delta spec.

## 2. Agent Config Compilation

- [x] 2.1 Propagate validated known settings without re-parsing OpenCode runtime semantics.
- [x] 2.2 Default root mode to `primary` and non-root mode to `subagent`, preserving explicit mode.
- [x] 2.3 Install Phase E compiled prompt and non-root description.
- [x] 2.4 Preserve non-task permission and generate direct-child-only `permission.task`.
- [x] 2.5 Handle OpenCode action-form permission with the minimum object normalization needed for task merge.

## 3. Collision, Depth, And Atomic Activation

- [x] 3.1 Reject existing `config.agent` identity collisions before mutation.
- [x] 3.2 Reject the OpenCode 1.18.25 built-in Agent ID set.
- [x] 3.3 Allow Agent IDs that merely match tool IDs.
- [x] 3.4 Merge `subagent_depth` as `max(existing ?? 1, hierarchy.maxDepth)`.
- [x] 3.5 Build the full next Agent map/depth before mutating config.
- [x] 3.6 Return the public `config` hook only after Stage A succeeds.
- [x] 3.7 Keep the activation gate false until config installation succeeds and false after config failure.

## 4. Verification

- [x] 4.1 Add Agent config snapshot/settings/mode/description tests.
- [x] 4.2 Add direct-child, grandchild, sibling/leaf task-permission tests through compiled config.
- [x] 4.3 Add user Agent collision and no-partial-mutation tests.
- [x] 4.4 Add all target built-in collision tests and tool-name non-collision test.
- [x] 4.5 Add subagent-depth raise/preserve tests.
- [x] 4.6 Add plugin config-hook activation and collision fail-closed tests.
- [x] 4.7 Run TypeScript typechecking and Node tests in the reconstructed current repository state.
- [ ] 4.8 Verify `openspec validate phase-f-opencode-config-activation --strict` in an environment with the OpenSpec CLI.
- [ ] 4.9 Verify the generated Phase F patch with the user's installed `@opencode-ai/plugin@1.18.25` and Windows filesystem.
