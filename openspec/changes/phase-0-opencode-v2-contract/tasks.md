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
- [x] 2.2 Register complete FOA Agent plans through OVA V2 `agentRegistration`, rejecting built-in and currently visible host Agent collisions. OpenCode owns races between transforms.
- [x] 2.3 Preserve source settings in V2 Agent definitions; block unapproved standalone-variant handling instead of dropping semantics. Host-level request-setting parity remains Phase 5 verification.

## 3. Phase 3 — V2 permissions and activation safety

- [x] 3.1 Translate delegation/other permissions with ordered rule preservation and deny-by-default direct-child control; prepare both capability bindings before host mutation, without exposing V2 setup.
- [x] 3.2 Test fail-closed behavior for missing Agents, detected collisions, permission tampering and partial setup failures. Native transform arbitration belongs to OpenCode.

## 4. Phase 4 — V1/V2 plugin integration and depth ownership

- [x] 4.1 Compose V2 setup through OVA Agent registration, permissions, inference gating, before-tool, events and lifecycle. Phase 5 publicly exports the already tested entrypoint.
- [x] 4.2 Stop V1 depth mutation and add regression tests for absent/smaller/larger host-owned values. V2 depth remains OpenCode-owned; native enforcement is deferred to Phase 5.
- [x] 4.3 Preserve the V1 loader surface and resource lifecycle; mock-test V2 successful setup, initial collision, staged transform failure/rollback, limiter blocking and disposal. Real-host lifecycle and replay remain Phase 5 gates.

## 5. Phase 5 — Real-host verification and release (in progress)

- [x] 5.0 Add a read-only effective-Agent/permission audit after V2 setup and reject/rollback malformed states; prove with unit regression tests that the early collision snapshot remains insufficient.
- [ ] 5.1 Run native OpenCode 1 and OpenCode 2 E2E (including nested delegation, restart/replay, depth, inference limits). Phase 5 exports V2 setup and adds a native HTTP Agent registry/reload probe; binaries are unavailable here.
- [ ] 5.2 Finalize remaining host-specific setting decisions with approval; never silently weaken semantics.
- [ ] 5.3 Run CI with published dependencies, OpenSpec strict validation, and actual native E2E before release tagging. Version 0.0.5 exports the V2 loader but does not claim completed native E2E.

- [x] 5.4 Add a self-contained native V2 Agent registry/reload probe that starts and tears down a dedicated server, without changing user config or invoking an LLM. Unit-test fixture creation, startup environment, and cleanup on success/failure. Real-binary execution remains 5.1.

## 6. Phase 6 — Preset command (implemented; native verification pending)

- [x] 6.1 Review and approve the selection file schema, global scope and file > plugin option > default precedence; strictly validate the amended OpenSpec.
- [ ] 6.2 Upgrade the verified OVA dependency and lock consistently; implement shared startup selection parsing, path safety and atomic save under the existing FOA root. Preserve V1 fallback and parallel semantics.
- [x] 6.3 Provide read-only candidate compiler preflight, separating order planning from writes; keep fresh activation collision checks and existing compiler behavior.
- [x] 6.4 Add V2 native `/preset` via the OVA TUI and server RPC boundary with listing, active/saved distinction, direct selection, cancellation, stale context rejection, error reporting and restart-required notice. Do not implement reload/restart or live rebinding.
- [x] 6.5 Narrow final audit exceptions and update audit tests, documentation and package exports; retain all legacy runtime and private import restrictions.
- [ ] 6.6 Test precedence, malformed/absent files, traversal and links, failed preflight, cancellation, atomic failure and concurrent writes; assert no host or source mutation on save and V1 regression compatibility.
- [ ] 6.7 Run `npm run check`, `openspec validate --all --strict`, and native isolated V2 command/save/restart verification. Record unavailable checks as pending. Do not close outstanding Phase 5 verification or tag release on mock evidence.

Initial implementation evidence: FOA 0.0.9 implements the shared startup selection, read-only compiler, atomic save with an exclusive cross-process lock, and native TUI entrypoint through OVA 0.5.5. Six new focused tests pass against the locally built OVA TUI adapter; the selected regression suite reports 30 passed and one Windows-only skip. Both repository audits pass. Registry metadata and integrity for OVA 0.5.5, public OpenCode plugin types, full dependency-backed CI, strict OpenSpec validation and isolated real-host restart evidence are unavailable here; 6.2, 6.6 and 6.7 remain pending. No Phase 5 gates are closed.

Subsequent verification: the maintainer approved the amended contract and reported strict OpenSpec validation (11/11), successful installation of the published dependency, and successful CI after the heap-measurement and import-allowlist test fixes. The revised lockfile is not available in the review snapshot. FOA 0.0.10 preserves exact preset identities at the TUI boundary and adds a regression for distinct whitespace-prefixed names and unmatched arguments. Native FOA save/restart verification and final release gates remain open; 6.2, 6.6 and 6.7 are not closed on incomplete local evidence.
