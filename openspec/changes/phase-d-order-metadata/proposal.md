## Why

Phase C produces a validated immutable hierarchy, but direct-child ordering is still derived from filesystem enumeration. Phase D must add the canonical persistent ordering metadata so later static prompt compilation can preserve existing routing-fragment prefixes when children are added, removed, renamed, or moved.

## What Changes

- Add `src/hierarchy/order.ts` as the sole owner of `order.json` parsing, validation, reconciliation, and atomic writes.
- Seed a missing `order.json` from the lexical direct-child IDs only when a parent has children.
- Preserve surviving existing entries in place, remove stale entries, and append only new children; multiple new children in one startup are sorted lexically within that appended batch.
- Treat rename as old removal plus new append and parent move as old-parent removal plus new-parent append.
- Strictly reject non-array JSON, non-string entries, duplicate IDs, invalid Agent IDs, symlinked metadata, and non-regular metadata paths.
- Validate every hierarchy `order.json` before performing reconciliation writes.
- Write changed metadata through a same-directory temporary file, file sync/close, and rename/replace.
- Rebuild immutable hierarchy `childIds` and deterministic DFS `ordered` from the reconciled direct-child order.
- Keep leaf Agents free of newly-created `order.json`; reconcile an existing stale leaf file to `[]` when needed.
- Archive Phase C and sync its enduring hierarchy-source contract into `openspec/specs/`.

Explicitly excluded: Markdown canonicalization/static prompt composition (E), generated `permission.task` and OpenCode config activation (F), standard Task integration verification (G), and inference limiting/resource hooks (H).

## Capabilities

### New Capabilities

- `child-order`: Defines persistent append-only direct-child ordering metadata and its application to immutable hierarchy compile input.

### Modified Capabilities

- `hierarchy-source-loader`: Phase D applies validated persistent child order after the Phase C source tree has been fully loaded and validated.

## Impact

- Adds one Node-standard-library-only hierarchy module and order-specific tests.
- `loadHierarchy()` now performs Phase C source validation first and Phase D order reconciliation second.
- No runtime scheduler, Task state, persistence database, watcher, custom tool, or prompt compiler is introduced.
