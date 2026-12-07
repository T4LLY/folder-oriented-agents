## Purpose

Define FOA plugin options, the global FOA preset-selection file, and the OpenCode-owned path-discovery boundary used before hierarchy loading.

## Requirements

### Requirement: Plugin Options Are Strictly Limited
FOA MUST accept only `preset` and `parallel` as top-level plugin options and MUST fail closed on unknown top-level fields.

#### Scenario: Legacy option is supplied
- **GIVEN** plugin options containing `configDir` or `databasePath`
- **WHEN** Phase B startup preflight parses the options
- **THEN** the options are rejected
- **AND** no OpenCode path discovery or FOA hook activation occurs

### Requirement: Preset Names Are Direct-Child Names
FOA MUST validate preset names from plugin options, the FOA selection file, and the preset command by the same direct-child name contract: a non-empty directory name that is not absolute, `.`, `..`, slash-containing, backslash-containing, or NUL-containing. Default selection MUST follow the startup precedence requirement below.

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
FOA MUST resolve the global OpenCode config root without instance-scoped SDK calls in plugin factory or initial `config` hook. Until an approved generation exposes that root synchronously, FOA MUST use its audited equivalent. V1 MUST mirror `Global.Path.config` in one audited module: non-empty `XDG_CONFIG_HOME` else `homedir()/.config`, then `opencode`. FOA MUST NOT derive the root from cwd, git-root, worktree or project ancestry, or substitute `OPENCODE_CONFIG_DIR` for `Global.Path.config`.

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
Phase B MUST stop after validated options, global path and preset-selection file preflight and MUST NOT read the preset hierarchy filesystem, compile Agent prompts, mutate OpenCode Agent config, or register runtime resource hooks.

#### Scenario: Phase B preflight succeeds
- **GIVEN** valid options, a verified global config path and an absent or valid selection file
- **WHEN** the plugin finishes Phase B initialization
- **THEN** it returns a hooks object with no runtime hooks or custom tools
- **AND** hierarchy loading remains deferred to Phase C

### Requirement: Preset Resolution Must Be Safe Across Host Generations
FOA MUST preserve `preset` selection and deterministic filesystem path behavior on V1 and V2 without making an instance-scoped SDK call during plugin initialization. If the V2 host's config-root semantics differ from V1, a generation-specific source must be verified before V2 is enabled rather than assuming the V1 root.

#### Scenario: V2 global path differs
- **GIVEN** a V2 configuration location cannot be established from a verified public or audited host contract
- **WHEN** FOA attempts initial preset resolution
- **THEN** FOA activation fails closed before loading the hierarchy

### Requirement: FOA Owns A Global Preset Selection File
FOA MUST use `<OpenCode global config>/folder-oriented-agents/config.json` as its single optional preset-selection file, alongside the existing `presets/` directory. Its UTF-8 strict JSON content MUST be an object containing exactly one required `preset` string that satisfies the direct-child name contract. FOA MUST reject malformed JSON, unknown fields, invalid names, non-regular files, symbolic links/junctions and unreadable existing files. Only a missing file MUST count as absent. `parallel` and all other plugin-option validation MUST remain unchanged. This file MUST NOT store Agent, Session, Task, scheduler or inference runtime state.

#### Scenario: Windows user selects a preset
- **GIVEN** the verified OpenCode global config root is `C:\Users\user\.config\opencode`
- **WHEN** FOA resolves its selection file
- **THEN** it uses `C:\Users\user\.config\opencode\folder-oriented-agents\config.json`
- **AND** existing Agent files remain under `folder-oriented-agents/presets/`

#### Scenario: Existing file is invalid
- **GIVEN** `config.json` exists but contains invalid JSON, an invalid preset name, or an unsupported field
- **WHEN** FOA performs startup preflight
- **THEN** activation fails closed with an actionable diagnostic
- **AND** FOA does not silently fall back to the plugin option or rewrite the file

### Requirement: Startup Preset Selection Has Deterministic Precedence
FOA MUST validate plugin options as before, then select the preset from a valid FOA selection file if present, otherwise from an explicit valid plugin `preset` option, otherwise `default`. Both V1 and V2 MUST use the same startup selection semantics. Startup without a selection file MUST NOT create one or migrate plugin options automatically. The file is global to the resolved config root, not a project or Session override. At startup the selected preset MUST be an ordinary direct-child directory of the presets root, not a symlink/junction. Missing or invalid selected hierarchy data MUST fail closed under the existing compiler and activation rules rather than falling back to another preset.

#### Scenario: Existing users have not created a selection file
- **GIVEN** the file is absent and plugin options specify `coding`
- **WHEN** FOA initializes
- **THEN** it selects `coding` without creating a selection file

#### Scenario: Saved selection differs from plugin options
- **GIVEN** the file contains `{"preset":"research"}` and plugin options specify `coding`
- **WHEN** FOA initializes in either supported generation
- **THEN** it selects `research`
- **AND** it does not change the plugin options or their parallel policy

#### Scenario: Selected preset is missing
- **GIVEN** the file selects a preset whose required hierarchy no longer exists
- **WHEN** a new activation starts
- **THEN** activation fails closed without selecting `default` or rewriting the saved choice

### Requirement: V2 Preset Command Saves A Next-Startup Selection
FOA V2 MUST provide a native TUI `/preset` command through the verified public OVA TUI and server RPC boundaries. Without an argument it MUST show eligible preset names, the currently active preset and the saved next-startup selection; with a preset name it MUST select that candidate directly. FOA MUST compare the non-empty argument delivered by the host and the dialog selection to candidate names exactly, without trimming, case folding, or falling back to another name. Only an absent or empty argument delivered by the host MUST open the dialog; names that the host cannot deliver verbatim MUST remain selectable through the dialog. Candidate names MUST be actual direct-child ordinary directories under the existing presets root; traversal, symlinks/junctions and invalid names MUST NOT be selectable or accepted. The server MUST resolve the root itself, validate the candidate through the same hierarchy, order, prompt, Agent and permission planning rules as startup for the target generation, and reject invalid input before saving. Preflight MUST be read-only, including order reconciliation planning, and MUST NOT mutate native Agent registrations, run inference, or treat the current FOA registry as a new-generation collision oracle. Fresh host registration checks MUST still run on startup. Cancellation MUST leave files and active state unchanged. V1 MUST retain its existing entrypoint and MUST NOT be claimed to offer a native TUI command without verified host capability.

#### Scenario: User selects a valid different preset
- **GIVEN** FOA is running `default` and `coding` is a valid candidate
- **WHEN** the user selects `coding` through `/preset` or enters `/preset coding`
- **THEN** FOA saves the selection file without calling an LLM
- **AND** the TUI reports that the selection applies on the next startup and requires a service restart for immediate user-directed activation
- **AND** the active preset remains `default`

#### Scenario: Names differ by leading whitespace
- **GIVEN** ordinary eligible directories named `coding` and ` coding`
- **WHEN** the TUI receives the exact argument ` coding` or the dialog returns that exact name
- **THEN** FOA saves ` coding`, not `coding`
- **AND** a non-empty argument with no exact match is rejected without opening the dialog or writing the selection file

#### Scenario: Selection is cancelled or invalid
- **GIVEN** the current selection is `default`
- **WHEN** the user cancels, names a missing/invalid preset, or candidate preflight fails
- **THEN** the file and active Agent configuration remain unchanged
- **AND** cancellation or the validation failure is reported without claiming a successful save

### Requirement: Selection Writes Are Atomic And Server-Owned
FOA MUST serialize its own concurrent selection writes for the shared config root and atomically replace the selection file through a same-directory temporary file, using sync and close before rename where supported. FOA MUST NOT overwrite an invalid existing file silently, report success before commit, or delete the prior file as a fallback for failed replacement. TUI requests MUST be bound to the intended server context; stale context or unavailable RPC MUST fail without writing. FOA MUST NOT write `opencode.json`, `opencode.jsonc`, Agent source files or `order.json` as part of selecting a preset, and MUST NOT use host storage or an independent runtime persistence subsystem for this purpose.

#### Scenario: Atomic save fails
- **GIVEN** a valid prior selection file
- **WHEN** the temporary write or replacement fails before commit
- **THEN** the prior file remains unchanged and the operation reports failure
- **AND** temporary-file cleanup is attempted without removing the prior selection

#### Scenario: Two save requests overlap
- **WHEN** two FOA requests target the same config root concurrently
- **THEN** FOA commits them in a serialized order or rejects a conflicting request
- **AND** the file never contains a partial JSON document

### Requirement: Preset Activation Remains Startup-Only
FOA MUST bind its active preset once per normal plugin initialization, and MUST NOT trigger a host reload, restart a service, watch files for changes, replace live Agent registrations, or rebind existing Sessions as a consequence of selecting or saving a preset. The user MUST remain responsible for restarting the OpenCode service when appropriate. The next normal initialization MUST read the latest saved selection and perform complete ordinary activation; FOA MUST NOT claim that successful saving proves successful activation. A host-initiated independent reinitialization also follows the ordinary startup contract. OpenCode MUST retain ownership of Session lifecycle, prior Agent references and service restart safety.

#### Scenario: Save while a service is running
- **GIVEN** `default` is active and `coding` has been saved
- **WHEN** the current plugin generation continues running
- **THEN** it retains its original Agent plans, prompts, permissions and resource bindings
- **AND** FOA neither aborts Sessions nor requests a host reload or restart

#### Scenario: User restarts the service
- **GIVEN** `coding` is saved while `default` is active
- **WHEN** the user restarts the OpenCode service and FOA initializes normally
- **THEN** FOA compiles and attempts to activate `coding` through its existing startup pipeline
- **AND** any activation failure is reported normally without resurrecting a different preset or altering the saved choice
