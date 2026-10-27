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

### Requirement: OpenCode Global Config Path Resolution Is Startup-Safe
FOA MUST resolve the global OpenCode config root without calling instance-scoped SDK routes during plugin factory or initial `config` hook execution. Until an approved generation exposes the same root synchronously, FOA MUST use the audited generation-equivalent config-root contract without instance-scoped startup SDK calls; on V1 this mirrors `Global.Path.config` in one audited module only: `XDG_CONFIG_HOME` when non-empty, otherwise `homedir()/.config`, followed by `opencode`. FOA MUST NOT derive this path from cwd, git-root, worktree, or project ancestry, and MUST NOT treat `OPENCODE_CONFIG_DIR` as a replacement for `Global.Path.config`.

#### Scenario: XDG config home is available
- **GIVEN** `XDG_CONFIG_HOME` is `/reported/config-home`
- **WHEN** Phase B resolves FOA paths for preset `default`
- **THEN** the OpenCode global config root is `/reported/config-home/opencode`
- **AND** the presets root is derived from `/reported/config-home/opencode/folder-oriented-agents/presets`
- **AND** no `client.path.get()` call occurs

#### Scenario: XDG config home is unavailable
- **GIVEN** `XDG_CONFIG_HOME` is absent or empty
- **AND** `homedir()` is `/home/user`
- **WHEN** Phase B resolves FOA paths
- **THEN** the OpenCode global config root is `/home/user/.config/opencode`
- **AND** no instance-scoped SDK fallback is attempted

#### Scenario: OpenCode exposes an additional config directory
- **GIVEN** `OPENCODE_CONFIG_DIR` is set
- **WHEN** Phase B resolves the FOA global preset root
- **THEN** that value does not replace OpenCode `Global.Path.config`

### Requirement: Phase B Does Not Load the Hierarchy
Phase B MUST stop after validated option/path preflight and MUST NOT read the preset filesystem, compile Agent prompts, mutate OpenCode Agent config, or register runtime resource hooks.

#### Scenario: Phase B preflight succeeds
- **GIVEN** valid options and a valid SDK-reported config path
- **WHEN** the plugin finishes Phase B initialization
- **THEN** it returns a hooks object with no runtime hooks or custom tools
- **AND** hierarchy loading remains deferred to Phase C

### Requirement: Preset Resolution Must Be Safe Across Host Generations
FOA MUST preserve `preset` selection and deterministic filesystem path behavior on V1 and V2 without making an instance-scoped SDK call during plugin initialization. If the V2 host's config-root semantics differ from V1, a generation-specific source must be verified before V2 is enabled rather than assuming the V1 root.

#### Scenario: V2 global path differs
- **GIVEN** a V2 configuration location cannot be established from a verified public or audited host contract
- **WHEN** FOA attempts initial preset resolution
- **THEN** FOA activation fails closed before loading the hierarchy
