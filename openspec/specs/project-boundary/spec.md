## Purpose

Define the stable architectural boundary for the clean FOA reimplementation so later phases add only static configuration-compilation responsibilities and do not revive the removed Agent runtime.

## ADDED Requirements

### Requirement: FOA Is a Static Configuration Compiler
`folder-oriented-agents` MUST be structured as a thin OpenCode plugin whose intended responsibility is to compile filesystem Agent hierarchy data into OpenCode Agent configuration, and MUST NOT establish an independent Agent runtime.

#### Scenario: Phase A plugin is loaded
- **GIVEN** the Phase A package has been built
- **WHEN** OpenCode imports and invokes the default plugin export
- **THEN** the plugin returns a valid hooks object
- **AND** no custom runtime behavior is registered

### Requirement: OpenCode Public Plugin Contract Is Version-Agnostic
The implementation MUST depend on the public `@opencode-ai/plugin` contract without pinning an exact OpenCode version, MAY use `@t4lly/opencode-version-adapter` for generation-independent capabilities that preserve FOA semantics, and MUST use public plugin/SDK surfaces rather than private OpenCode implementation imports.

#### Scenario: Dependency contract is inspected
- **GIVEN** the Phase A repository
- **WHEN** production dependencies are inspected
- **THEN** `@opencode-ai/plugin` uses an unversioned dependency specifier
- **AND** `@t4lly/opencode-version-adapter` is the only approved compatibility-layer production dependency
- **AND** production code requires no private OpenCode source package path

### Requirement: Runtime Subsystems Are Absent
The new implementation MUST NOT create custom delegation, Task, scheduler, persistence, Host, or runtime subsystem directories as part of the repository skeleton.

#### Scenario: Source tree is inspected
- **GIVEN** Phase A has been applied
- **WHEN** the `src/` tree is inspected
- **THEN** `delegation/`, `task/`, `scheduler/`, `persistence/`, `host/`, and `runtime/` do not exist

### Requirement: Phase A Registers No Custom Tools
The Phase A plugin MUST NOT register `delegate`, `delegate_parallel`, or any other custom tool.

#### Scenario: Plugin hooks are created
- **GIVEN** the Phase A plugin entrypoint
- **WHEN** it is invoked
- **THEN** the returned hooks object contains no `tool` registry

### Requirement: Version Support Is Demonstrated, Not Inferred
FOA MUST preserve the supported V1 entrypoint while implementing V2 through the public OVA boundary. It MUST NOT advertise V2 support solely because the plugin loads or unit tests using mocked host domains pass; host lifecycle, Agent visibility, permission evaluation, and nested delegation require real V2 evidence.

#### Scenario: V2 plugin loads but permission parity is unverified
- **WHEN** the V2 plugin factory returns successfully
- **THEN** support is still not declared complete
- **AND** integration verification must confirm native Agent registration and delegation
