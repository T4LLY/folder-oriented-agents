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
FOA MUST reject legacy delegation/task engines, runtime persistence, dynamic hierarchy injection, filesystem hot reload, private OpenCode imports, and startup SDK config-path reentry through the final audit. The narrowly scoped global preset-selection `config.json` under the existing FOA root is permitted as static user configuration, not runtime persistence; legacy configuration readers and `resource-policy.json` remain forbidden. The built plugin MUST use only relative imports, Node built-ins, and approved public OVA runtime imports, including its verified TUI subpath.

#### Scenario: A private OpenCode import is introduced
- **WHEN** `npm run check` runs on the production tree
- **THEN** validation fails even when there is no LOC ceiling

### Requirement: Release Checks Require Behavioral Evidence
FOA MUST retain full Node test coverage, cutover and final audits, OpenSpec validation, and real OpenCode source/runtime verification for every generation that is declared supported. A V2 unit-test-only or plugin-load-only success MUST NOT count as full support.

#### Scenario: V2 claims production support
- **WHEN** release readiness is evaluated
- **THEN** V1 regression tests and V2 Agent/permission/depth/inference lifecycle E2E tests must pass
- **AND** failed or unavailable real-host verification is reported rather than treated as success

### Requirement: Preset Selection Requires Native Restart Evidence
FOA MUST verify the native V2 preset command with an isolated service and separate temporary FOA config root, using verified OVA capabilities, and MUST test both no live activation after save and activation after user-equivalent service restart. V1 startup regression, invalid selection, cancellation, atomic save failure, and no automatic reload MUST be tested. Mock tests alone MUST NOT establish native command compatibility.

#### Scenario: Preset command passes before restart
- **GIVEN** an isolated V2 service uses a valid initial preset
- **WHEN** a different preset is saved and the registry is checked before and after an explicit service restart
- **THEN** the original Agent configuration remains before restart and the changed Agent configuration appears after normal activation
- **AND** no normal user configuration is changed or model request made
