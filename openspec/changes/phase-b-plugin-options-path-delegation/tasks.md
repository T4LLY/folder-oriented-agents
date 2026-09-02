## 1. OpenSpec Phase Transition

- [x] 1.1 Archive the completed Phase A change.
- [x] 1.2 Sync the Phase A `project-boundary` requirement into `openspec/specs/`.
- [x] 1.3 Add the Phase B proposal, design, tasks, and delta spec.

## 2. Plugin Options

- [x] 2.1 Implement `preset` defaulting and direct-child/traversal validation.
- [x] 2.2 Reject all unknown top-level plugin options, including legacy configuration fields.
- [x] 2.3 Implement strict `parallel` structural validation with mandatory global default.
- [x] 2.4 Validate provider/model keys and positive safe-integer limits.
- [x] 2.5 Keep `parallel` absent as an explicit no-limiter state.

## 3. OpenCode Path Delegation

- [x] 3.1 Read the OpenCode path through public `client.path.get()`.
- [x] 3.2 Derive FOA config, presets, selected preset, and orchestrator paths from `Path.config`.
- [x] 3.3 Add defense-in-depth preset containment validation.
- [x] 3.4 Add no XDG/home/git/cwd config-location fallback.

## 4. Plugin Preflight and Verification

- [x] 4.1 Run option parsing before SDK path discovery.
- [x] 4.2 On options/path failure, log through `client.app.log()` and return an inert hooks object.
- [x] 4.3 Add tests for default/valid/invalid options, path derivation, SDK-only path ownership, and fail-closed behavior.
- [ ] 4.4 Verify TypeScript typechecking and Node tests pass against `@opencode-ai/plugin@1.18.25`.
- [x] 4.5 Verify the Phase B patch applies cleanly on top of the committed Phase A state.
