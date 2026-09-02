## 1. OpenSpec Phase Transition

- [x] 1.1 Archive the Phase G change.
- [x] 1.2 Sync the enduring Phase G `standard-task-contract` capability into `openspec/specs/`.
- [x] 1.3 Add the Phase H proposal, design, tasks, and `inference-parallel-policy` delta spec.

## 2. Policy Resolution And Limiter

- [x] 2.1 Resolve exact model, provider default, then global default.
- [x] 2.2 Use independent effective buckets and FIFO order within one bucket.
- [x] 2.3 Track only active counts, FIFO waiters, held Sessions, and waiting Sessions.
- [x] 2.4 Reject duplicate acquire as an internal invariant failure.
- [x] 2.5 Make release/cancel idempotent and make dispose reject waiters without aborting OpenCode Sessions.

## 3. OpenCode Resource Hooks

- [x] 3.1 Acquire in `chat.params` only for active FOA Agents.
- [x] 3.2 Use resolved `input.model.providerID` and `input.model.id`; do not infer model/provider from settings.
- [x] 3.3 Release in `tool.execute.before` before Task/tool execution.
- [x] 3.4 Release/cancel from `session.idle`, `session.error`, and `session.deleted` with defensive `session.status` idle support.
- [x] 3.5 Keep inactive and non-FOA calls as no-ops.
- [x] 3.6 Omit resource hooks when `parallel` is not configured.

## 4. Verification

- [x] 4.1 Test exact/provider/global resolution, independent buckets, FIFO, cancellation, disposal, and duplicate acquire.
- [x] 4.2 Test limit-one parent release before nested child inference.
- [x] 4.3 Test activation gate and non-FOA bypass.
- [x] 4.4 Extend the real OpenCode 1.18.25 source verifier for required hook/event surfaces.
- [x] 4.5 Run TypeScript typechecking and Node tests.
- [ ] 4.6 Run `npm run contract:opencode -- <OpenCode-v1.18.25-source-root>` against the user's actual OpenCode 1.18.25 checkout.
- [ ] 4.7 Verify `openspec validate phase-h-inference-parallel-policy --strict` in an environment with the OpenSpec CLI.
