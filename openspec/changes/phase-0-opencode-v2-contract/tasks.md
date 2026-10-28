## 0. Contract and audit reset

- [x] 0.1 Archive completed Phase J as historical material; make this Phase 0 the sole active change.
- [x] 0.2 Remove the aggregate LOC counter, hard ceiling, and output from the live final audit without weakening import/runtime/dependency checks.
- [x] 0.3 Promote `final-audit` to an enduring current capability and remove hard ceilings from all current OpenSpec authority.
- [x] 0.4 Update normative host/permission/depth/limiter responsibilities for V1/V2; leave unchanged generation-neutral capability contracts alone.
- [x] 0.5 Document OVA 0.4.4 as the planned host boundary but do not modify the V1 production dependency in a contract-only patch.
- [x] 0.6 Add regression tests for LOC ceiling removal and continued audit enforcement.
- [ ] 0.7 Verify repository CI and `openspec validate phase-0-opencode-v2-contract --type change --strict`; record environmental limitations.

## 1. Phase 1 — Split the existing compiler boundary

- [x] 1.1 Separate generation-neutral compiled Agent data from the V1 config representation without altering V1 behavior.
- [x] 1.2 Verify V1 output, collision handling, ordering, prompts, and tests remain equivalent through baseline and regression checks.

## 2. Phase 2 — V2 Agent registration (future)

- [x] 2.1 Upgrade the package/lock OVA dependency to the verified 0.4.4-compatible release (package registry verification remains environment-dependent).
- [ ] 2.2 Install complete FOA Agent plans through OVA V2 `agentRegistration` with effective collision verification. Mapping and snapshot preflight are prepared and unit tested; host-wide collision/replay guarantee is not yet demonstrated, so V2 setup remains unexported.
- [x] 2.3 Preserve source settings in V2 Agent definitions; block unapproved standalone-variant handling instead of dropping semantics. Host-level request-setting parity remains Phase 5 verification.

## 3. Phase 3 — V2 permissions and activation safety

- [x] 3.1 Translate delegation/other permissions with ordered rule preservation and deny-by-default direct-child control; prepare both capability bindings before host mutation, without exposing V2 setup.
- [ ] 3.2 Verify fail-closed behavior under missing Agents, collision, transform replay, and partial setup failure. Pure preflight/missing-child/alias-conflict tests pass, but actual host registration/replay atomicity remains unverified; V2 setup stays disabled.

## 4. Phase 4 — V1/V2 plugin integration and depth ownership

- [x] 4.1 Compose private V2 setup through OVA Agent registration, permissions, inference gating, before-tool, events and lifecycle. This is testable but intentionally not exported as an OpenCode V2 `setup` until Phase 5 validates host collision/replay guarantees.
- [x] 4.2 Stop V1 depth mutation and add regression tests for absent/smaller/larger host-owned values. V2 depth remains OpenCode-owned; native enforcement is deferred to Phase 5.
- [x] 4.3 Preserve the V1 loader surface and resource lifecycle; mock-test V2 successful setup, initial collision, staged transform failure/rollback, limiter blocking and disposal. Real-host lifecycle and replay remain Phase 5 gates.

## 5. Phase 5 — Real-host verification and release (in progress)

- [x] 5.0 Add a read-only effective-Agent/permission audit after V2 setup and reject/rollback malformed states; prove with unit regression tests that the early collision snapshot remains insufficient.
- [ ] 5.1 Test OpenCode 1 and OpenCode 2 (including native nested delegation, collisions, restart/replay, depth restrictions, and inference limits). Actual host binaries are unavailable in the patch-building environment, and V2 activation remains disabled for safety.
- [ ] 5.2 Finalize remaining host-specific setting decisions with approval; never silently weaken semantics.
- [ ] 5.3 Run CI with the published runtime dependencies and OpenSpec strict validation, update README and finalize release tagging only after native feature verification. Version 0.0.4 represents partial Phase 5 verification, not V2 support.
