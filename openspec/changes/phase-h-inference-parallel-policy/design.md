## Context

The canonical design limits only concurrent provider/model inference. OpenCode 1.18.25 already owns Task execution, child Sessions, tool execution, cancellation, errors, and recovery. A Task-wide semaphore would deadlock nested delegation at limit one if the parent retained capacity while the child waited.

## Decisions

### Effective buckets

Policy resolution is exact model, then provider default, then global default. The selected policy level is also the accounting bucket:

- exact model -> `(providerID, modelID)` bucket
- provider default -> `providerID` bucket
- global default -> one global bucket

Different effective buckets are independent.

### Permit lifecycle

`chat.params` acquires because OpenCode invokes it after model/provider resolution while preparing the provider request. `tool.execute.before` releases because provider inference has already produced a tool call and the tool must not consume inference capacity. This release point also prevents parent -> child Task deadlock at limit one.

Text-only/error completion uses Session events as fallback. `release()` and `cancel()` are idempotent. A waiting Session that becomes idle is safely canceled rather than left queued.

### Minimal state

The limiter stores only bucket active counts/FIFO waiters and Session-to-held/waiting mappings. It stores no Agent hierarchy, Task, Attempt, Session history, retry state, or persistence.

## Non-goals

- No Task concurrency control.
- No tool/shell process concurrency control.
- No API rate-window scheduler.
- No retry or timeout policy.
- No Session abort ownership.
- No custom Task wrapper.
