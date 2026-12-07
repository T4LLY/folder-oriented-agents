## Purpose

Preserve the Version 3 cutover boundary by keeping the retired runtime architecture and dependencies out of production code.

## Requirements

### Requirement: Legacy Runtime Architecture Remains Absent
FOA MUST NOT contain the previous delegation, scheduler, Task-state, persistence, Host-adapter, runtime-core, or diagnostics architecture after the Version 3 cutover.

#### Scenario: Validation runs on the production tree
- **WHEN** the cutover audit scans `src/`
- **THEN** no forbidden legacy directory or file exists
- **AND** no strong legacy runtime symbol is present in production source

### Requirement: Legacy Runtime Dependencies Remain Absent
FOA MUST NOT depend on `p-queue` or SQLite-related runtime packages after cutover.

#### Scenario: Package metadata is audited
- **WHEN** `package.json` and `package-lock.json` are checked
- **THEN** no forbidden legacy dependency is present

### Requirement: Cutover Does Not Add Compatibility Bridges
FOA MUST NOT restore old runtime/configuration behavior through aliases, migration readers, compatibility adapters, or replacement schedulers. The explicitly specified global preset-selection file is a new static configuration contract, not a reader for retired runtime configuration.

#### Scenario: Old runtime compatibility is requested implicitly by existing files
- **WHEN** the Version 3 plugin is built
- **THEN** only the current plugin options/filesystem contract, including the narrow preset-selection file, is implemented
- **AND** no old runtime bridge is activated

### Requirement: Cutover Audit Is Validation-Time Only
The cutover audit MUST run as development validation and MUST NOT be imported into the production plugin runtime.

#### Scenario: Plugin starts normally
- **WHEN** OpenCode loads FOA
- **THEN** no cutover audit filesystem scan executes as part of plugin startup
