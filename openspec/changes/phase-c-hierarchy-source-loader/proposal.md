## Why

Phase B established strict FOA plugin options and OpenCode-owned config path discovery. Phase C must now turn the selected preset's filesystem tree into deterministic readonly source data without introducing execution state or pre-implementing ordering/prompt/config/runtime behavior from later phases.

## What Changes

- Treat `<preset>/orchestrator` as the fixed root Agent.
- Recursively interpret every direct child directory as a child Agent.
- Validate Agent IDs with the canonical lowercase ASCII contract and enforce global uniqueness.
- Require root `agent.md` and `settings.json`; require non-root `agent.md`, `description.md`, `parent.md`, and `settings.json`.
- Reject symlinked Agent directories and required files detectable through Node filesystem metadata.
- Reject whitespace-only required Markdown while preserving source bytes for later Phase E canonicalization.
- Add target-1.18.25 minimal structural validation for the allowed `settings.json` fields, while rejecting reserved/deprecated/legacy/unknown top-level fields and `permission.task`.
- Produce readonly `AgentSource` and `Hierarchy` data including parent/children topology and maximum depth.
- Run hierarchy loading during startup preflight while still returning no runtime hooks.
- Archive Phase B and sync its completed capability into the canonical OpenSpec specs tree.

Explicitly excluded: `order.json` parsing/reconciliation (D), Markdown canonicalization/static prompt composition (E), OpenCode Agent config mutation/activation (F), Task integration verification (G), and inference limiting/resource hooks (H).

## Capabilities

### New Capabilities

- `hierarchy-source-loader`: Defines filesystem-to-readonly-hierarchy loading, filesystem safety, Agent identity, required source files, and minimal settings validation.

### Modified Capabilities

None.

## Impact

- Adds `src/config/settings.ts`, `src/hierarchy/loader.ts`, and `src/hierarchy/types.ts`.
- Phase C adds startup filesystem reads only; no watcher or runtime filesystem access is introduced.
- No scheduler, persistence, Task wrapper, runtime registry, or hierarchy execution state is introduced.
