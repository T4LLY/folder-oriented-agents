## ADDED Requirements

### Requirement: Final Audit Enforces The Thin Production Boundary
FOA MUST provide a deterministic final audit that fails if forbidden legacy runtime markers, dynamic hierarchy injection, hot reload, startup instance-SDK path discovery, config-path derivation outside `src/config/preset.ts`, or private OpenCode imports appear in production source.

#### Scenario: Legacy responsibility returns to production source
- **WHEN** the final audit scans `src/**/*.ts`
- **THEN** the audit fails before release validation can pass

### Requirement: Production Dependency Surface Is Explicit And Narrow
FOA MUST keep unversioned `@opencode-ai/plugin@*` as the public v1 host contract, MUST allow only `@t4lly/opencode-version-adapter@^0.1.0` as the additional production compatibility dependency, and MUST keep the package-lock root dependency specifiers consistent.

#### Scenario: An unapproved production dependency is added
- **WHEN** the final audit reads package metadata
- **THEN** the audit fails

### Requirement: Production LOC Stays Below The Canonical Hard Ceiling
FOA production TypeScript MUST remain at or below 1,200 nonblank lines without removing required validation merely to satisfy the limit.

#### Scenario: Production source grows beyond the hard ceiling
- **WHEN** the final audit counts nonblank `src/**/*.ts` lines
- **THEN** the audit fails and reports the measured count

### Requirement: Built Plugin Uses Only The Approved Runtime Adapter
The compiled FOA JavaScript MUST use only relative module imports, Node built-ins, and `@t4lly/opencode-version-adapter`; no other third-party bare runtime import is allowed.

#### Scenario: Full repository validation runs
- **WHEN** the built `dist/**/*.js` files are inspected by the Node test suite
- **THEN** the only third-party bare runtime import is `@t4lly/opencode-version-adapter`

### Requirement: Platform And Prompt Regressions Remain Executable Tests
The final validation gate MUST include Windows config-path behavior, symlink/junction safety, and prompt byte-stability tests rather than replacing them with documentation-only assertions.

#### Scenario: Full repository validation runs
- **WHEN** `npm run check` executes
- **THEN** the Node test suite exercises the applicable platform and prompt stability contracts
- **AND** repository-level cutover/final audits execute after the tests

### Requirement: OpenCode Host Contract Uses Real Source
Final host-contract verification MUST inspect an actual OpenCode source checkout without requiring an exact version and MUST NOT substitute an FOA-owned Task simulator.

#### Scenario: Final host contract is verified
- **WHEN** `contract:opencode` is given an OpenCode source root
- **THEN** it verifies the standard Task/inference-hook source contracts regardless of the checkout version string
