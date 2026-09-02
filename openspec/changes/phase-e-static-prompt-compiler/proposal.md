## Why

Phase D stabilizes each Agent's direct-child order, but the hierarchy still contains raw Markdown source strings. Phase E must perform the canonical startup-only prompt compilation that converts those raw sources into byte-stable OpenCode-ready prompt/description text without introducing runtime prompt composition.

## What Changes

- Add `src/hierarchy/compiler.ts` as a pure static Markdown/prompt compiler.
- Canonicalize every consumed Markdown fragment by removing a leading UTF-8 BOM, converting CRLF/lone CR to LF, trimming only outer whitespace, and preserving body formatting.
- Compile each Agent prompt as its canonical `agent.md` followed by only its direct children's canonical `parent.md` fragments in reconciled `order.json` order, separated by exactly two LF bytes.
- Canonicalize non-root `description.md` for later OpenCode Agent config use.
- Add generated-heading-free readonly `CompiledAgentSource` / `CompiledHierarchy` data that omits `parentPrompt` and raw `agentPrompt` from the Phase F boundary.
- Run static prompt compilation during startup preflight after hierarchy/order loading while still registering no runtime hooks or custom tools.
- Archive Phase D and sync its enduring `child-order` capability into `openspec/specs/`.

Explicitly excluded: `permission.task` generation, Agent collision handling, `subagent_depth`, config mutation/activation (F), standard Task integration verification (G), and inference limiting/resource hooks (H).

## Capabilities

### New Capabilities

- `static-prompt-compiler`: Defines canonical Markdown transformation and direct-child-only static prompt composition.

### Modified Capabilities

- None. Phase D already defines the reconciled child order consumed by this compiler.

## Impact

- Adds one pure hierarchy compiler module and prompt compiler tests.
- Adds readonly compiled data types while retaining raw `Hierarchy` as the source/order boundary.
- The plugin startup preflight now executes Phase E compilation once and discards no filesystem invariants.
- No runtime hierarchy state, watcher, dynamic system transform, Task wrapper, scheduler, or persistence is introduced.
