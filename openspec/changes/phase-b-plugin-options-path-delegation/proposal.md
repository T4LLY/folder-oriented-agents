## Why

Phase A locked the clean reimplementation boundary. Phase B establishes the only FOA-specific configuration ingress and delegates OpenCode configuration-path discovery to the public SDK before any filesystem hierarchy is loaded.

## What Changes

- Parse plugin options with a strict top-level allowlist containing only `preset` and `parallel`.
- Default `preset` to `default` and reject traversal/non-direct-child preset names.
- Validate the Phase B `parallel` policy shape without implementing inference limiting yet.
- Obtain the OpenCode config directory exclusively through `client.path.get()`.
- Derive `<config>/folder-oriented-agents/presets/<preset>/orchestrator` from the SDK-reported config path.
- Keep the plugin inert when options or path preflight fails and report the failure through `client.app.log()`.
- Archive the completed Phase A OpenSpec change and sync its project-boundary delta into the canonical OpenSpec specs tree.

Explicitly excluded: hierarchy filesystem loading (C), `order.json` reconciliation (D), prompt compilation (E), config mutation/activation (F), Task integration verification (G), and the `InferenceLimiter` implementation (H).

## Capabilities

### New Capabilities

- `plugin-options-path`: Defines strict FOA plugin options and SDK-owned OpenCode config path discovery.

### Modified Capabilities

None.

## Impact

- Adds `src/config/options.ts` and `src/config/preset.ts`.
- The OpenCode plugin performs Phase B startup preflight but still registers no runtime hooks or custom tools.
- No XDG, home-directory, git-root, worktree-discovery, database-path, or legacy FOA config loader is introduced.
