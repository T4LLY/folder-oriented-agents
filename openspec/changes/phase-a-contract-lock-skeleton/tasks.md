## 1. Repository Contract

- [x] 1.1 Initialize the ESM TypeScript package and compiler configuration.
- [x] 1.2 Pin `@opencode-ai/plugin` exactly to `1.18.25` and keep it as the only production dependency.
- [x] 1.3 Add the canonical Version 3 specification under `docs/`.
- [x] 1.4 Create the permitted source-tree skeleton without forbidden runtime subsystem directories.

## 2. Minimal Plugin Surface

- [x] 2.1 Add the minimal `FolderOrientedAgentsError` helper.
- [x] 2.2 Add a default OpenCode `Plugin` entrypoint that returns an empty hooks object.
- [x] 2.3 Keep OpenCode logging as a direct local `client.app.log()` helper without a diagnostics abstraction.

## 3. OpenSpec and Verification

- [x] 3.1 Add OpenSpec project configuration and Phase A change artifacts.
- [x] 3.2 Add smoke tests for plugin loading, zero hooks, forbidden-directory absence, and production dependency boundary.
- [x] 3.3 Verify TypeScript typechecking and Node smoke tests pass.
- [x] 3.4 Verify the generated patch applies cleanly to an empty `git init` repository.
