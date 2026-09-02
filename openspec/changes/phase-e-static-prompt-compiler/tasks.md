## 1. OpenSpec Phase Transition

- [x] 1.1 Archive the Phase D change.
- [x] 1.2 Sync the enduring Phase D `child-order` capability into `openspec/specs/`.
- [x] 1.3 Add the Phase E proposal, design, tasks, and `static-prompt-compiler` delta spec.

## 2. Markdown Canonicalization

- [x] 2.1 Add leading UTF-8 BOM removal.
- [x] 2.2 Normalize CRLF and lone CR to LF.
- [x] 2.3 Trim only outer whitespace.
- [x] 2.4 Preserve internal Markdown/body whitespace and add no headings.

## 3. Static Prompt Compilation

- [x] 3.1 Compile each Agent's own canonical `agent.md` first.
- [x] 3.2 Append only direct-child canonical `parent.md` fragments in reconciled `childIds` order.
- [x] 3.3 Join fragments with exactly `\n\n`.
- [x] 3.4 Canonicalize `description.md` separately.
- [x] 3.5 Add readonly compiled Agent/hierarchy types that omit raw routing fragments.
- [x] 3.6 Execute Phase E compilation once during plugin startup preflight.

## 4. Verification

- [x] 4.1 Add BOM/CRLF/lone-CR/trim/body-preservation tests.
- [x] 4.2 Add order-sensitive direct-child prompt snapshot test.
- [x] 4.3 Add grandchild non-leak test.
- [x] 4.4 Add description canonicalization and compiled-boundary tests.
- [x] 4.5 Add equivalent-line-ending byte-stability test.
- [x] 4.6 Run TypeScript typechecking and Node tests in the reconstructed current repository state.
- [ ] 4.7 Verify `openspec validate phase-e-static-prompt-compiler --strict` in an environment with the OpenSpec CLI.
- [ ] 4.8 Verify the generated Phase E patch with the user's installed `@opencode-ai/plugin@1.18.25` and Windows filesystem.
