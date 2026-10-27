## Purpose

Define the ongoing repository and release boundary audit for FOA across supported OpenCode generations. Supersedes the aggregate LOC limit in archived Phase J.

## Requirements

### Requirement: No Aggregate Production LOC Ceiling
FOA MUST NOT enforce an aggregate source LOC ceiling or fail CI on total or per-file line counts. A source file beyond 600 lines MUST prompt responsibility/maintainability review before feature addition, but line count alone MUST NOT force an artificial split or rejected release.

#### Scenario: Source grows above the historical ceiling
- **GIVEN** valid production TypeScript grows beyond 1,200 nonblank lines
- **WHEN** `npm run audit:final` runs
- **THEN** the audit does not reject the build for LOC alone
- **AND** legacy architecture, dependency, and import boundary checks remain enforced

### Requirement: Dependency Boundary Is Small And Version-Independent
FOA MUST depend on exactly the public `@opencode-ai/plugin` and `@t4lly/opencode-version-adapter` runtime packages unless a separate approved architecture change extends this set. The declared adapter version MUST be consistent with the lockfile, but the repository audit MUST NOT hardcode a retired adapter release. `@opencode-ai/plugin` MUST retain its intended unversioned `*` dependency specifier.

#### Scenario: OVA is upgraded
- **WHEN** the repository dependency version is updated in both package and lockfile
- **THEN** the final audit allows the new OVA version
- **AND** the audit still rejects unexpected third-party runtime dependencies

### Requirement: Runtime Ownership And Imports Remain Restricted
FOA MUST reject legacy delegation/task engines, runtime persistence, dynamic hierarchy injection, filesystem hot reload, private OpenCode imports, and startup SDK config-path reentry through the final audit. The built plugin MUST use only relative imports, Node built-ins, and the approved OVA runtime import.

#### Scenario: A private OpenCode import is introduced
- **WHEN** `npm run check` runs on the production tree
- **THEN** validation fails even when there is no LOC ceiling

### Requirement: Release Checks Require Behavioral Evidence
FOA MUST retain full Node test coverage, cutover and final audits, OpenSpec validation, and real OpenCode source/runtime verification for every generation that is declared supported. A V2 unit-test-only or plugin-load-only success MUST NOT count as full support.

#### Scenario: V2 claims production support
- **WHEN** release readiness is evaluated
- **THEN** V1 regression tests and V2 Agent/permission/depth/inference lifecycle E2E tests must pass
- **AND** failed or unavailable real-host verification is reported rather than treated as success
