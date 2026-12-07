## MODIFIED Requirements

### Requirement: Cutover Does Not Add Compatibility Bridges
FOA MUST NOT restore old runtime/configuration behavior through aliases, migration readers, compatibility adapters, or replacement schedulers. The explicitly specified global preset-selection file is a new static configuration contract, not a reader for retired runtime configuration.

#### Scenario: Old runtime compatibility is requested implicitly by existing files
- **WHEN** the Version 3 plugin is built
- **THEN** only the current plugin options/filesystem contract, including the narrow preset-selection file, is implemented
- **AND** no old runtime bridge is activated
