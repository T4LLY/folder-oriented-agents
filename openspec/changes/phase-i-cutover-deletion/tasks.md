## 1. OpenSpec Phase Transition

- [x] 1.1 Archive the Phase H change.
- [x] 1.2 Sync the enduring Phase H `inference-parallel-policy` capability into `openspec/specs/`.
- [x] 1.3 Add the Phase I proposal, design, tasks, and `cutover-boundary` delta spec.

## 2. Legacy Surface Removal Gate

- [x] 2.1 Verify legacy runtime directories are absent.
- [x] 2.2 Verify legacy config loader, prompt composer, SQLite typing, and adapter files are absent.
- [x] 2.3 Reject strong legacy runtime symbols from production source.
- [x] 2.4 Reject `p-queue` and SQLite-related dependencies from package manifest and lockfile.
- [x] 2.5 Do not add a compatibility bridge or migration runtime.

## 3. Verification

- [x] 3.1 Add the cutover audit to `npm run check`.
- [x] 3.2 Test that the audit passes on the current repository.
- [x] 3.3 Reconfirm the production dependency surface is only `@opencode-ai/plugin@1.18.25`.
- [x] 3.4 Run TypeScript typechecking and Node tests.
- [ ] 3.5 Verify `openspec validate phase-i-cutover-deletion --strict` in an environment with the OpenSpec CLI.
