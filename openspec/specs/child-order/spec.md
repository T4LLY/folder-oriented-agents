## Purpose

Define the persistent direct-child ordering metadata that stabilizes later parent routing-prompt composition without introducing runtime hierarchy state.

## ADDED Requirements

### Requirement: Order Metadata Is A Plain Agent ID Array
FOA MUST represent `order.json` as a JSON array containing only valid Agent ID strings and MUST reject non-array JSON, non-string entries, duplicate entries, and IDs that do not match `^[a-z0-9_-]+$`.

#### Scenario: Duplicate child ID is stored
- **GIVEN** a parent's `order.json` contains `["a","a"]`
- **WHEN** Phase D validates order metadata
- **THEN** hierarchy loading fails closed
- **AND** the duplicate order is not applied

### Requirement: Missing Parent Order Is Seeded Lexically
When an Agent has direct children and no `order.json`, FOA MUST create the initial order from the current direct-child IDs in lexical order.

#### Scenario: Initial children are C and A
- **GIVEN** a parent has direct children `c` and `a` and no `order.json`
- **WHEN** Phase D reconciles the parent
- **THEN** its order becomes `["a","c"]`
- **AND** the same startup state produces the same serialized bytes

### Requirement: Existing Child Positions Are Append-Only Stable
FOA MUST preserve the relative positions of existing children that still exist, MUST remove stale children, and MUST append new children after the retained prefix; multiple new children discovered in one startup MUST be lexically sorted only within that appended batch.

#### Scenario: B is added to A C
- **GIVEN** existing order `["a","c"]`
- **AND** current direct children are `a`, `b`, and `c`
- **WHEN** Phase D reconciles the parent
- **THEN** the resulting order is `["a","c","b"]`

#### Scenario: Multiple children are added together
- **GIVEN** existing order `["a"]`
- **AND** new direct children `d`, `b`, and `c` appear in one startup
- **WHEN** Phase D reconciles the parent
- **THEN** the resulting order is `["a","b","c","d"]`

### Requirement: Rename And Parent Move Do Not Preserve Old Position
FOA MUST treat a renamed Agent as removal of the old ID plus append of the new ID, and MUST treat a parent move as removal from the old parent's order plus append to the new parent's order.

#### Scenario: A is renamed to D
- **GIVEN** existing order `["a","b"]`
- **AND** Agent `a` is renamed to `d`
- **WHEN** Phase D reconciles the hierarchy
- **THEN** the resulting order is `["b","d"]`

### Requirement: Order Files Are Validated Before Reconciliation Writes
FOA MUST read and validate all existing hierarchy order files before writing any planned order reconciliation for that startup.

#### Scenario: A later parent has corrupt metadata
- **GIVEN** an earlier parent would need a reconciliation write
- **AND** a later parent's `order.json` is invalid JSON
- **WHEN** Phase D plans hierarchy ordering
- **THEN** loading fails closed before the earlier parent is rewritten

### Requirement: Each Changed Order File Is Replaced Atomically
FOA MUST write changed `order.json` content through a same-directory temporary file, MUST sync and close the temporary file where supported by the Node API, and MUST rename/replace it onto the final path.

#### Scenario: Order changes from A C to A C B
- **GIVEN** a valid parent whose reconciled order differs from stored metadata
- **WHEN** Phase D persists the new order
- **THEN** the final file contains the complete new JSON array
- **AND** FOA does not intentionally expose a partially-written final file

### Requirement: Reconciled Order Is Applied To Immutable Hierarchy Data
After successful reconciliation, FOA MUST expose each Agent's `childIds` in reconciled order and MUST rebuild deterministic hierarchy DFS ordering from those child IDs without adding execution state.

#### Scenario: Stored order differs from lexical filesystem order
- **GIVEN** current child directories would enumerate lexically as `a,b,c`
- **AND** reconciled order is `["a","c","b"]`
- **WHEN** hierarchy loading completes
- **THEN** the parent's `childIds` is `["a","c","b"]`
- **AND** descendant traversal follows that order

### Requirement: Leaves Do Not Require New Order Metadata
FOA MUST NOT require or create `order.json` for a leaf that has no existing order metadata, and MAY reconcile an existing stale leaf order to `[]`.

#### Scenario: New leaf has no order file
- **GIVEN** a valid leaf Agent with zero direct children and no `order.json`
- **WHEN** Phase D processes the hierarchy
- **THEN** hierarchy loading succeeds
- **AND** no `order.json` is created for that leaf
