## Why

Version 3 is a clean reimplementation: the previous runtime-heavy repository is reference material, not a compatibility target. The first change therefore needs to lock the new package and OpenCode boundaries before any hierarchy or runtime-facing behavior is added.

## What Changes

- Pin `@opencode-ai/plugin` exactly to `1.18.25`.
- Create the Version 3 source-tree skeleton without forbidden runtime subsystem directories.
- Add a minimal typed error helper.
- Add a loadable OpenCode plugin entrypoint that registers no hooks or custom tools yet.
- Keep OpenCode logging as a direct `client.app.log()` helper in the plugin module rather than a diagnostics abstraction.
- Add the canonical Version 3 specification under `docs/`.
- Establish OpenSpec project rules for the Phase A through Phase J reimplementation.
- Add smoke checks for the Phase A boundary.

Explicitly deferred: plugin options/path handling (B), hierarchy loading (C), `order.json` (D), prompt compilation (E), config activation (F), standard Task integration verification (G), and inference limiting (H).

## Capabilities

### New Capabilities

- `project-boundary`: Defines FOA as a thin static configuration compiler on the public OpenCode plugin contract, with runtime subsystems and custom tools absent.

### Modified Capabilities

None.

## Impact

- New ESM TypeScript package skeleton.
- Production dependency surface contains only `@opencode-ai/plugin@1.18.25`.
- Previous `p-queue`, SQLite, delegation, Task, scheduler, Host-adapter, and runtime architecture is not introduced.
