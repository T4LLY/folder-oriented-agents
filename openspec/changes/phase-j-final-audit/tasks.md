## 1. OpenSpec Phase Transition

- [x] 1.1 Archive the Phase I change.
- [x] 1.2 Sync the enduring Phase I `cutover-boundary` capability into `openspec/specs/`.
- [x] 1.3 Add the Phase J proposal, design, tasks, and `final-audit` delta spec.

## 2. Final Repository Audit

- [x] 2.1 Enforce unversioned production dependency `@opencode-ai/plugin@*` in manifest and lockfile root specifier.
- [x] 2.2 Count production nonblank LOC and fail above the canonical 1,200-line hard ceiling.
- [x] 2.3 Reject private OpenCode imports from production source.
- [x] 2.4 Reject strong legacy runtime, dynamic hierarchy injection, hot reload, startup `client.path.get()`, and config-path derivation outside `src/config/preset.ts`.
- [x] 2.5 Keep all final audit logic outside the production plugin runtime.

## 3. Platform And Stability Regression Gate

- [x] 3.1 Add a Windows-only absolute-drive config path regression test.
- [x] 3.2 Retain symlink/junction rejection tests in the full test suite.
- [x] 3.3 Retain prompt byte-stability tests in the full test suite.
- [x] 3.4 Retain cutover, config atomicity, standard Task boundary, and limiter regression tests.

## 4. Verification

- [x] 4.1 Run TypeScript typechecking, Node tests, cutover audit, and final audit.
- [x] 4.2 Confirm production LOC is below the hard ceiling.
- [x] 4.3 Confirm production dependency surface is exactly the unversioned public OpenCode plugin.
- [ ] 4.4 Run `npm run contract:opencode -- <OpenCode-source-root>` against a real checkout.
- [ ] 4.5 Verify `openspec validate phase-j-final-audit --strict` in an environment with the OpenSpec CLI.
