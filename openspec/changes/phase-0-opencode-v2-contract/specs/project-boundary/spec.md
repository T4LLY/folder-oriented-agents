## ADDED Requirements

### Requirement: V2 Support Requires Native Host Evidence
FOA MUST not advertise V2 support from mock tests or plugin-load success alone. It MUST verify native Agent visibility, permissions, depth, lifecycle, and V1 regression compatibility.

#### Scenario: Plugin load succeeds but no native delegation was tested
- **WHEN** V2 plugin initialization succeeds
- **THEN** V2 support remains unverified until native host E2E completes
