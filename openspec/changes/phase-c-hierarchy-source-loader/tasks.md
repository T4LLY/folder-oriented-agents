## 1. OpenSpec Phase Transition

- [x] 1.1 Archive the completed Phase B change.
- [x] 1.2 Sync the Phase B `plugin-options-path` capability into `openspec/specs/`.
- [x] 1.3 Add the Phase C proposal, design, tasks, and delta spec.

## 2. Hook-Safe Agent Settings

- [x] 2.1 Add strict allowlisting for the target-1.18.25 settings fields.
- [x] 2.2 Validate non-empty model/variant, finite temperature/top_p, mode, hidden, color, steps, and plain-object options.
- [x] 2.3 Validate OpenCode permission action/rule structures without reproducing permission evaluation.
- [x] 2.4 Reject `permission.task`, reserved prompt/identity fields, deprecated shortcuts, legacy FOA shortcuts, and unknown top-level fields.
- [x] 2.5 Keep `{}` valid and preserve provider/model semantic validation for OpenCode.

## 3. Hierarchy Loader

- [x] 3.1 Load the fixed `orchestrator` root and recursively scan direct child directories.
- [x] 3.2 Enforce Agent ID syntax, reserved-root semantics, and global uniqueness.
- [x] 3.3 Enforce root/non-root required file sets and non-empty Markdown.
- [x] 3.4 Reject symlinked/junction Agent entries and required files with `lstat` checks.
- [x] 3.5 Return readonly `AgentSource`/`Hierarchy` data with parent IDs, child IDs, depths, deterministic source order, and max depth.
- [x] 3.6 Do not parse or reconcile `order.json` before Phase D.

## 4. Plugin Preflight and Verification

- [x] 4.1 Run Phase C hierarchy loading after successful Phase B option/path preflight.
- [x] 4.2 Keep the returned hook object empty and log hierarchy failure as inactive startup preflight.
- [x] 4.3 Add settings tests for accepted fields, forbidden fields, permission shapes, color, and scalar validation.
- [x] 4.4 Add hierarchy tests for root/nested loading, IDs, duplicates, required files, symlinks, max depth, and Phase D deferral.
- [ ] 4.5 Verify TypeScript typechecking and Node tests against `@opencode-ai/plugin@1.18.25`.
- [ ] 4.6 Verify `openspec validate phase-c-hierarchy-source-loader --strict`.
- [x] 4.7 Verify the Phase C patch applies cleanly on top of the committed Phase B state.
