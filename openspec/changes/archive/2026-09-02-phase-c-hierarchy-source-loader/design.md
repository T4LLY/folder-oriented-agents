## Context

The canonical Version 3 contract defines the filesystem hierarchy as FOA's core DSL: directory nesting is Agent topology, folder basename is Agent ID, and required Markdown/JSON files are static compile sources. The previous implementation already demonstrated useful `lstat`-based safety invariants, but its runtime registry, max-depth runtime setting, and broad settings schema are not part of the reimplementation.

OpenCode v1.18.25's Agent config schema accepts `model`, `variant`, `temperature`, `top_p`, `mode`, `hidden`, `color`, `steps`, `options`, and `permission` among other fields. FOA intentionally permits only the canonical subset because config-hook mutation occurs after OpenCode's normal Agent config normalization.

## Goals / Non-Goals

**Goals:**
- Load one selected preset deterministically into readonly compile input.
- Keep all hierarchy identity/topology validation in FOA because OpenCode's native Agent loader has different flat-file semantics.
- Retain `lstat`/ordinary-file/ordinary-directory/symlink safety.
- Validate only the target-version-known settings envelope and basic value shapes.
- Compute topology and maximum hierarchy depth without a runtime depth limit.

**Non-Goals:**
- Read or mutate `order.json`.
- Canonicalize Markdown line endings/BOM/spacing or compose final prompts.
- Generate `permission.task`.
- Build a runtime registry API, Task lookup, execution context, status, persistence, or recovery.
- Resolve whether configured models, variants, credentials, or provider options exist.

## Decisions

### Decision: Phase C preserves Markdown source text

Phase C checks required Markdown with `trim()` only to reject whitespace-only sources. It returns the original UTF-8 string unchanged. BOM removal, newline normalization, outer trim, and fragment joining remain Phase E responsibilities.

### Decision: Every direct child directory is structural input

No grouping-only directory or ignored directory naming convention exists. Child directory enumeration is lexical only to make the Phase C source model deterministic; `order.json` semantics are not applied until Phase D.

### Decision: Settings validation mirrors only verified public config shapes

The validator allows only the canonical target-1.18.25 top-level keys. Color validation matches OpenCode v1.18.25 (`#RRGGBB` or the seven theme names). Permission validation accepts OpenCode action strings and granular action maps while rejecting `permission.task`, which is reserved for topology compilation in Phase F.

The parser does not validate provider/model existence, permission precedence, provider option semantics, or temperature/provider compatibility.

### Decision: Readonly source data replaces a runtime registry

The loader returns plain `AgentSource` records, a `ReadonlyMap`, a deterministic source-order array, and `maxDepth`. It exposes no mutation/status/execution methods and holds no Session or Task state.

## Rejected Alternatives

- Reusing the previous `HierarchyRegistry` class: carries runtime-oriented lookup methods that are unnecessary compile-state surface.
- Keeping `hierarchy.maxDepth`: Version 3 delegates runtime depth enforcement to OpenCode and requires only computed maximum depth.
- Parsing `order.json` during traversal: belongs to Phase D and would couple two independently testable contracts.
- Reusing the old broad Zod schema: accepts deprecated/legacy shortcuts and duplicates more OpenCode semantics than Version 3 permits.
- Using OpenCode's native Agent glob loader: its flat Markdown semantics and symlink behavior do not implement the FOA filesystem DSL.
