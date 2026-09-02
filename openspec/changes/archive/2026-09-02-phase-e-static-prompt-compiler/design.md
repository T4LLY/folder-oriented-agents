## Context

Phase C loads raw Markdown and validates filesystem structure. Phase D reconciles `childIds` into the persistent direct-child order. Phase E now has all inputs needed to produce deterministic prompt bytes without reading the filesystem again. The canonical specification requires every Agent's final prompt to contain its own `agent.md` followed only by direct-child `parent.md` fragments; grandchildren must never leak upward.

## Goals / Non-Goals

**Goals:**
- Produce byte-stable prompt and description strings from already-loaded source data.
- Keep Markdown normalization minimal and exactly specified.
- Consume Phase D `childIds` as the sole child fragment order.
- Make grandchild/non-direct routing leakage structurally impossible.
- Keep the compiler pure and startup-only.
- Provide a clean readonly input for Phase F.

**Non-Goals:**
- Read source files again.
- Generate headings, catalogs, hierarchy dumps, IDs, timestamps, diagnostics, or dynamic availability blocks.
- Generate `permission.task` or mutate OpenCode config.
- Inject prompt content at session/turn time.
- Recreate OpenCode Agent normalization or runtime semantics.

## Decisions

### Decision: Canonicalization is a small pure string function

`canonicalizeMarkdown()` removes one leading BOM if present, converts CRLF and lone CR to LF, then applies `trim()`. It performs no internal whitespace normalization, Markdown formatting, heading insertion, or content rewriting.

The loader already rejects whitespace-only required Markdown, so the compiler does not become a second filesystem validation layer.

### Decision: Parent routing fragments are consumed only by the direct parent

For one source Agent, the compiler begins with canonical `agentPrompt`, walks that Agent's reconciled `childIds`, resolves each direct child from the already-loaded hierarchy, verifies the child's `parentId`, and appends only that child's canonical `parentPrompt`.

A child's own `parentPrompt` is not copied onto its compiled Agent record. This keeps the Phase F object from accidentally treating routing source as child prompt content.

### Decision: Fragment separator is exactly two LF bytes

Canonical fragments are joined with `\n\n`. No extra leading/trailing separator is added because each fragment is already outer-trimmed.

### Decision: Description is canonicalized separately

`description.md` is Markdown source and therefore receives the same canonicalization. It remains a separate `description` field because OpenCode's Task catalog consumes Agent description separately from prompt text.

### Decision: Compilation produces a second readonly representation

Raw `Hierarchy` remains the filesystem/source representation. `CompiledHierarchy` retains ID, topology, depth, settings, description, final prompt, order, and max depth, but omits raw `agentPrompt`/`parentPrompt`. This is the intended Phase F boundary.

## Rejected Alternatives

- Mutating `AgentSource.agentPrompt` in place: blurs raw-source and compiled boundaries.
- Canonicalizing in the loader: mixes Phase C filesystem validation with Phase E compilation and makes phase behavior harder to test.
- Re-reading child `parent.md` in the compiler: duplicates filesystem access and bypasses the immutable startup source model.
- Recursively collecting descendant `parent.md`: violates direct-child routing semantics.
- Auto-generating child headings: changes user-authored prompt bytes and violates the canonical contract.
- Runtime `experimental.chat.system.transform`: reintroduces dynamic prompt composition explicitly prohibited by Version 3.
