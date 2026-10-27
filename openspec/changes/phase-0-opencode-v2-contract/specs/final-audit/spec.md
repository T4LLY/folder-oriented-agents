## ADDED Requirements

### Requirement: Aggregate LOC Ceiling Is Revoked
FOA MUST NOT reject CI or release on the total nonblank lines of `src/**/*.ts` or a per-file LOC number. The final audit MUST retain forbidden-runtime, private-import, dependency, and lockfile consistency checks.

#### Scenario: Source grows over the retired limit
- **GIVEN** `src/**/*.ts` contains more than 1,200 nonblank lines
- **WHEN** the final audit runs
- **THEN** it does not fail because of the line count
- **AND** source and dependency boundary checks remain in force

### Requirement: Release Audit Allows Verified OVA Upgrades
FOA MUST permit updated `@t4lly/opencode-version-adapter` versions when package and lockfile agree, MUST keep the public `@opencode-ai/plugin@*` dependency, and MUST reject other production packages unless a separate architecture change approves them.

#### Scenario: OVA version is upgraded consistently
- **GIVEN** package and lockfile declare the same upgraded OVA requirement
- **WHEN** the final audit runs
- **THEN** an outdated hardcoded OVA specifier does not reject the upgrade
