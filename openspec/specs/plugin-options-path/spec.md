## Purpose

Define the only FOA-specific configuration ingress and the OpenCode-owned path-discovery boundary used before hierarchy loading.

## ADDED Requirements

### Requirement: Plugin Options Are Strictly Limited
FOA MUST accept only `preset` and `parallel` as top-level plugin options and MUST fail closed on unknown top-level fields.

#### Scenario: Legacy option is supplied
- **GIVEN** plugin options containing `configDir` or `databasePath`
- **WHEN** Phase B startup preflight parses the options
- **THEN** the options are rejected
- **AND** no OpenCode path discovery or FOA hook activation occurs

### Requirement: Preset Names Are Direct-Child Names
FOA MUST default an omitted `preset` to `default`, and an explicit preset MUST be a non-empty direct-child directory name that is not absolute, `.`, `..`, slash-containing, backslash-containing, or NUL-containing.

#### Scenario: Traversal preset is supplied
- **GIVEN** a preset value of `../other`
- **WHEN** the preset is parsed
- **THEN** startup preflight fails closed

### Requirement: Parallel Policy Validation Is Strict
When `parallel` is present, FOA MUST require a positive safe-integer global `default`, MUST validate any provider/model limits as positive safe integers, MUST require non-empty provider/model keys, and MUST reject unknown fields. When `parallel` is absent, FOA MUST NOT invent a concurrency limit.

#### Scenario: Parallel configuration is omitted
- **GIVEN** plugin options with no `parallel` field
- **WHEN** Phase B parses the options
- **THEN** the compiled option data contains no parallel policy
- **AND** no hidden default concurrency limit is introduced

#### Scenario: Invalid nested limit is supplied
- **GIVEN** a model concurrency limit of zero
- **WHEN** Phase B parses the options
- **THEN** startup preflight fails closed

### Requirement: OpenCode Owns Config Path Discovery
FOA MUST obtain the OpenCode config path through the public `PluginInput.client.path.get()` SDK surface and MUST NOT compute a fallback from XDG, home-directory, cwd, git-root, or worktree discovery.

#### Scenario: SDK reports a config path
- **GIVEN** `client.path.get()` returns a `Path` whose `config` is `/reported/config`
- **WHEN** Phase B resolves FOA paths for preset `default`
- **THEN** the presets root is derived from `/reported/config/folder-oriented-agents/presets`
- **AND** environment config-directory values do not affect the result

#### Scenario: SDK path discovery fails
- **GIVEN** `client.path.get()` fails or does not provide a usable config path
- **WHEN** Phase B startup preflight runs
- **THEN** FOA remains inert
- **AND** FOA does not attempt an XDG/home-directory fallback

### Requirement: Phase B Does Not Load the Hierarchy
Phase B MUST stop after validated option/path preflight and MUST NOT read the preset filesystem, compile Agent prompts, mutate OpenCode Agent config, or register runtime resource hooks.

#### Scenario: Phase B preflight succeeds
- **GIVEN** valid options and a valid SDK-reported config path
- **WHEN** the plugin finishes Phase B initialization
- **THEN** it returns a hooks object with no runtime hooks or custom tools
- **AND** hierarchy loading remains deferred to Phase C
