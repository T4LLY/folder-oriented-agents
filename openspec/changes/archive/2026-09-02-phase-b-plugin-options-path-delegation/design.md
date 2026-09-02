## Context

The canonical Version 3 contract allows FOA-owned plugin options but delegates OpenCode config-location semantics to OpenCode. The target public plugin API accepts `Record<string, unknown>` options, and the target SDK exposes `client.path.get()` with a `Path` result containing `config`.

Phase B must establish this boundary before hierarchy loading so later filesystem work receives one validated preset name and one SDK-reported config root.

## Goals / Non-Goals

**Goals:**
- Strictly validate the FOA-owned `preset` and `parallel` option envelope.
- Reject legacy and unknown option fields rather than carrying compatibility aliases.
- Resolve the FOA preset path solely from `client.path.get().config`.
- Keep path/options failures inert and observable through OpenCode logging.
- Keep validation logic independent of Agent runtime semantics.

**Non-Goals:**
- Read or validate the preset filesystem.
- Build the hierarchy or compile prompts.
- Resolve provider/model concurrency limits at request time.
- Register `chat.params`, `event`, `tool.execute.before`, `config`, or custom tools.
- Discover config directories from environment variables, home directories, cwd ancestry, or git state.

## Decisions

### Decision: Manual strict validation for the small FOA-owned option envelope

The Phase B schema is small enough that explicit guards are clearer and smaller than adding another production dependency. Unknown fields fail closed at the top level and within `parallel` provider/model policy objects.

Provider `default` and `models` remain optional because the canonical resolution order can fall through to the global `parallel.default`; the global default is mandatory whenever `parallel` is present.

### Decision: Ask the SDK for data directly and throw on transport/API failure

`client.path.get({ throwOnError: true })` keeps the call on the public SDK surface. In `@opencode-ai/sdk` 1.18.25, the generated method type uses the default fields response shape, so FOA reads the typed `Path` from the returned `.data` field. A failure is handled by the plugin preflight catch and does not trigger any FOA fallback path logic.

### Decision: Derive paths with Node path APIs and retain a containment check

Even after preset syntax validation, path resolution verifies that the selected preset remains below the computed presets root. Phase C will own ordinary-directory and symlink checks; Phase B does not touch the filesystem.

## Rejected Alternatives

- Reading `XDG_CONFIG_HOME`, `HOME`, `%USERPROFILE%`, or platform-specific config locations: duplicates OpenCode path ownership.
- Reintroducing `configDir` or `databasePath`: violates the Version 3 configuration contract.
- Implementing `InferenceLimiter` now: belongs to Phase H.
- Checking whether the preset/orchestrator directory exists now: belongs to Phase C.
