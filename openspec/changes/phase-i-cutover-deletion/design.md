## Context

The old implementation contained delegation, scheduler, Task state, persistence, Host adapters, diagnostics, a prompt composer, and `p-queue`. The Version 3 reimplementation did not migrate those modules. Because there is little physical deletion left to perform in this new repository, Phase I is primarily a negative-contract enforcement phase.

## Decisions

### Audit exact legacy architecture rather than generic words

The audit rejects known legacy directories/files and strong legacy runtime symbols. It does not ban generic words such as `task`, `session`, or `runtime` inside documentation or OpenCode integration code, because the new implementation legitimately delegates those concepts to OpenCode.

### Audit both manifest and lockfile

A forbidden dependency is a cutover violation whether it is declared directly or appears in the resolved lockfile. The audit therefore checks both surfaces.

### Keep the audit outside production runtime

The cutover checker lives under `scripts/` and runs during project validation. It is not imported by the plugin and does not increase runtime state or hooks.

## Non-goals

- No compatibility adapter for old configuration or runtime APIs.
- No migration reader for old SQLite/runtime state.
- No alias for old delegation tools.
- No scheduler replacement.
- No semantic changes to the Phase H limiter.
