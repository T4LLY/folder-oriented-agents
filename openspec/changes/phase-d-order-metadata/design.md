## Context

The canonical Version 3 contract uses `order.json` only to stabilize the order in which each parent's direct-child `parent.md` fragments will later be appended. It is not execution state and must not grow into a registry, scheduler, or database. Phase C already provides a fully validated tree with lexical direct-child enumeration, which is sufficient as the current-child input for Phase D.

## Goals / Non-Goals

**Goals:**
- Make direct-child order persistent and deterministic across filesystem/OS enumeration differences.
- Preserve existing child positions while appending new children only at the tail.
- Keep rename and parent-move behavior mechanical: remove from the old order, append to the new order.
- Reject corrupt metadata before using it.
- Avoid unnecessary rewrites when the semantic order is unchanged.
- Apply the reconciled order to immutable compile input for Phase E.

**Non-Goals:**
- Compose prompts or canonicalize Markdown.
- Add timestamps, versions, wrappers, history, or runtime status to `order.json`.
- Make order changes transactional across multiple parent files.
- Watch the filesystem or hot reload hierarchy data.
- Reintroduce persistence, scheduling, or Task lifecycle state.

## Decisions

### Decision: Validate all order files before any order write

`loadHierarchy()` first completes Phase C structural validation. Phase D then reads and validates every Agent's existing `order.json` into an in-memory reconciliation plan before writing any changed metadata. A corrupt later file therefore cannot cause earlier valid order files to be rewritten during that startup.

This does not claim a multi-file transaction: an I/O failure during the write phase can still leave already-renamed parent files updated. Each individual file update remains atomic.

### Decision: Missing parent order uses lexical seed; existing order preserves positions

For a missing order file with current children, the initial order is the lexical child-ID list. For an existing order, surviving entries retain their exact relative positions, stale entries disappear, and current children absent from the existing order are appended as one lexically sorted batch.

This makes `A,C` plus new `B` become `A,C,B`, not `A,B,C`.

### Decision: Reconciled order becomes hierarchy child order

Phase C's lexical `childIds` are scan input only. After Phase D, each `AgentSource.childIds` is replaced by the reconciled order and the hierarchy DFS `ordered` array is rebuilt from those child IDs. The immutable source records remain free of execution state.

### Decision: Atomic writes use only Node standard APIs

Changed order metadata is serialized as the deterministic compact JSON array plus one trailing LF. It is written to a unique same-directory temporary file with exclusive creation, synced, closed, then renamed onto `order.json`. Temporary files are removed best-effort on failure.

### Decision: Leaf metadata is not created unnecessarily

A leaf without `order.json` remains without one. If a leaf already has stale entries, reconciliation may replace it with `[]`, matching the canonical contract.

## Rejected Alternatives

- Re-sorting the full child set every startup: destroys append-only prefix stability.
- Storing timestamps/version objects: adds metadata with no semantic value and destabilizes bytes.
- Writing `order.json` during recursive source traversal: can mutate early parents before a later hierarchy validation failure is discovered.
- Keeping lexical `childIds` and making Phase E re-read order files: would duplicate filesystem reads and ordering responsibility across phases.
- Using a database or file watcher: expands FOA beyond static startup compilation.
