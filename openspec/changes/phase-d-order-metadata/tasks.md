## 1. OpenSpec Phase Transition

- [x] 1.1 Archive the Phase C change.
- [x] 1.2 Sync the enduring Phase C `hierarchy-source-loader` capability into `openspec/specs/`.
- [x] 1.3 Add the Phase D proposal, design, tasks, and `child-order` delta spec.

## 2. Order Parsing And Reconciliation

- [x] 2.1 Add strict `order.json` array parsing and Agent ID validation.
- [x] 2.2 Reject duplicate, non-string, invalid-ID, symlinked, and non-regular order metadata.
- [x] 2.3 Seed missing parent order from lexical current direct children.
- [x] 2.4 Preserve surviving entries, remove stale entries, and append new children as a lexical batch.
- [x] 2.5 Preserve rename as remove+append and parent move as old-remove/new-append.
- [x] 2.6 Avoid creating order metadata for leaves that do not already have it.

## 3. Write Safety And Hierarchy Application

- [x] 3.1 Read and validate every order file before performing any reconciliation write.
- [x] 3.2 Write changed metadata via same-directory temporary file, sync/close, and rename.
- [x] 3.3 Rebuild readonly Agent sources with reconciled `childIds`.
- [x] 3.4 Rebuild deterministic hierarchy DFS `ordered` from reconciled child order.
- [x] 3.5 Preserve `maxDepth` and all Phase C source/settings data without execution state.

## 4. Verification

- [x] 4.1 Add initial-seed and repeated-start byte-stability tests.
- [x] 4.2 Add add/remove/rename/move/multiple-new reconciliation tests.
- [x] 4.3 Add corrupt JSON, duplicate, invalid ID, non-string, and symlink rejection tests.
- [x] 4.4 Add validation-before-write and leaf-no-file tests.
- [x] 4.5 Run TypeScript typechecking and Node tests in the reconstructed current repository state.
- [ ] 4.6 Verify `openspec validate phase-d-order-metadata --strict` in an environment with the OpenSpec CLI.
- [ ] 4.7 Verify the generated Phase D patch with the user's installed `@opencode-ai/plugin@1.18.25` and Windows filesystem.
