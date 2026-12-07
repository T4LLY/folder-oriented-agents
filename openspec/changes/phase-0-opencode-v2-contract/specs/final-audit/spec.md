## MODIFIED Requirements

### Requirement: Runtime Ownership And Imports Remain Restricted
FOA MUST reject legacy delegation/task engines, runtime persistence, dynamic hierarchy injection, filesystem hot reload, private OpenCode imports, and startup SDK config-path reentry through the final audit. The narrowly scoped global preset-selection `config.json` under the existing FOA root is permitted as static user configuration, not runtime persistence; legacy configuration readers and `resource-policy.json` remain forbidden. The built plugin MUST use only relative imports, Node built-ins, and approved public OVA runtime imports, including its verified TUI subpath.

#### Scenario: A private OpenCode import is introduced
- **WHEN** `npm run check` runs on the production tree
- **THEN** validation fails even when there is no LOC ceiling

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

### Requirement: Preset Selection Requires Native Restart Evidence
FOA MUST verify the native V2 preset command with an isolated service and separate temporary FOA config root, using verified OVA capabilities, and MUST test both no live activation after save and activation after user-equivalent service restart. V1 startup regression, invalid selection, cancellation, atomic save failure, and no automatic reload MUST be tested. Mock tests alone MUST NOT establish native command compatibility.

#### Scenario: Preset command passes before restart
- **GIVEN** an isolated V2 service uses a valid initial preset
- **WHEN** a different preset is saved and the registry is checked before and after an explicit service restart
- **THEN** the original Agent configuration remains before restart and the changed Agent configuration appears after normal activation
- **AND** no normal user configuration is changed or model request made
