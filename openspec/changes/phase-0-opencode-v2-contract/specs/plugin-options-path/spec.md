## ADDED Requirements

### Requirement: Preset Resolution Must Be Safe Across Host Generations
FOA MUST resolve presets from a verified host-appropriate config root without an instance-scoped SDK reentry during startup and MUST fail closed rather than guess a V2 root.

#### Scenario: V2 config root is unresolved
- **WHEN** V2 startup has no verified way to resolve the global config root
- **THEN** FOA does not load a preset or publish V2 activation
