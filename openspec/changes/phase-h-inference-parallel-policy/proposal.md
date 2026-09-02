## Why

OpenCode 1.18.25 owns Task/Session execution but does not expose a native provider/model inference concurrency policy. Phase H therefore adds the one remaining FOA-owned runtime control: a small inference-only keyed FIFO gate that does not recreate a hierarchy scheduler or Task runtime.

## What Changes

- Resolve configured concurrency in `provider + model exact -> provider default -> global default` order.
- Add a minimal `InferenceLimiter` keyed by the effective policy bucket.
- Acquire only from `chat.params` for active FOA Agents using the resolved OpenCode model.
- Release at `tool.execute.before` so tool execution and nested Task execution do not hold inference capacity.
- Use `session.idle`, `session.error`, and `session.deleted` as lifecycle fallbacks, with `session.status` idle as defensive compatibility input.
- Keep resource hooks inert until Phase F config activation succeeds.
- Bypass non-FOA Agents and omit the limiter entirely when `parallel` is not configured.
- Extend the OpenCode 1.18.25 source contract verifier to check the public hook/event surfaces Phase H relies on.

## Capabilities

### New Capabilities

- `inference-parallel-policy`: Defines inference-only concurrency resolution, keyed FIFO permit lifecycle, OpenCode hook integration, cancellation, and disposal.

### Modified Capabilities

- None. Phase H consumes the existing plugin options and activation gate without changing their configuration semantics.

## Impact

- Adds `src/resource/inference-limiter.ts` and `src/opencode/resource-hooks.ts`.
- Adds no scheduler dependency and no Task/delegation runtime.
- `parallel` remains opt-in; omission leaves OpenCode/provider concurrency untouched.
