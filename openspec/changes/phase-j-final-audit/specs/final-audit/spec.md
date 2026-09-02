## ADDED Requirements

### Requirement: Final Audit Enforces The Thin Production Boundary
FOA MUST provide a deterministic final audit that fails if forbidden legacy runtime markers, dynamic hierarchy injection, hot reload, self-derived OpenCode config-path logic, or private OpenCode imports appear in production source.

#### Scenario: Legacy responsibility returns to production source
- **WHEN** the final audit scans `src/**/*.ts`
- **THEN** the audit fails before release validation can pass

### Requirement: Production Dependency Surface Is Exactly Pinned
FOA MUST keep `@opencode-ai/plugin@1.18.25` as its only production dependency and MUST keep the package-lock root dependency consistent with that pin.

#### Scenario: Another production dependency is added
- **WHEN** the final audit reads package metadata
- **THEN** the audit fails

### Requirement: Production LOC Stays Below The Canonical Hard Ceiling
FOA production TypeScript MUST remain at or below 1,200 nonblank lines without removing required validation merely to satisfy the limit.

#### Scenario: Production source grows beyond the hard ceiling
- **WHEN** the final audit counts nonblank `src/**/*.ts` lines
- **THEN** the audit fails and reports the measured count

### Requirement: Platform And Prompt Regressions Remain Executable Tests
The final validation gate MUST include Windows config-path behavior, symlink/junction safety, and prompt byte-stability tests rather than replacing them with documentation-only assertions.

#### Scenario: Full repository validation runs
- **WHEN** `npm run check` executes
- **THEN** the Node test suite exercises the applicable platform and prompt stability contracts
- **AND** repository-level cutover/final audits execute after the tests

### Requirement: OpenCode Host Contract Uses Real 1.18.25 Source
Final host-contract verification MUST continue to inspect an actual OpenCode 1.18.25 source checkout and MUST NOT substitute an FOA-owned Task simulator.

#### Scenario: Final host contract is verified
- **WHEN** `contract:opencode` is given an OpenCode source root
- **THEN** it verifies the pinned version and standard Task/inference-hook source contracts
