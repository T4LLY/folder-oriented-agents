## MODIFIED Requirements

### Requirement: Preset Resolution Must Be Safe Across Host Generations
FOA MUST preserve `preset` selection and deterministic filesystem path behavior on V1 and V2 without making an instance-scoped SDK call during plugin initialization. If the V2 host's config-root semantics differ from V1, a generation-specific source must be verified before V2 is enabled rather than assuming the V1 root.

#### Scenario: V2 global path differs
- **GIVEN** a V2 configuration location cannot be established from a verified public or audited host contract
- **WHEN** FOA attempts initial preset resolution
- **THEN** FOA activation fails closed before loading the hierarchy

#### Scenario: V2 config root is unresolved
- **WHEN** V2 startup has no verified way to resolve the global config root
- **THEN** FOA does not load a preset or publish V2 activation
