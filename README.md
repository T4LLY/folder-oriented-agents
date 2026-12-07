# folder-oriented-agents

`folder-oriented-agents` (FOA) is an OpenCode plugin that compiles a filesystem Agent hierarchy into OpenCode Agent configuration. It is not an Agent runtime.

The current normative contracts are in `openspec/specs/`; `docs/folder-oriented-agents-reimplementation-spec-ver3.md` and archived changes document the completed V1 reimplementation.

## OpenCode compatibility

OpenCode v1 retains its `server` entrypoint; OpenCode v2 exports `setup` through OVA. The dependency target is now `^0.5.5` for the verified OVA app-slot TUI adapter and Promise-compatible RPC bridge. Typecheck, tests and native V2 verification with the published adapter are required before declaring compatibility.

The optional inference limiter is wired through `@t4lly/opencode-version-adapter` for the shared model-request, before-tool, host-event, and lifecycle capabilities. FOA config activation remains on the public V1 `config` hook. The host alone owns `subagent_depth` (V1) and `experimental.subagent_depth` (V2); FOA does not set either. The V2 `setup` entrypoint is exported; OpenCode owns cross-plugin transform scheduling and namespace arbitration.

## Preset selection (V2 TUI)

`/preset` lists the active and saved next-startup choices; `/preset coding` saves directly. FOA matches the argument delivered by OpenCode exactly, without trimming or case folding. Use the selection dialog for names with leading or trailing whitespace that the host command parser may normalize. The selection is stored in `<OpenCode global config>/folder-oriented-agents/config.json` as strict JSON `{"preset":"coding"}`. Both generations use file > plugin option > default. The `parallel` option is unchanged. The command does not reload the service, mutate the active registry, or invoke an LLM. Restart the OpenCode service yourself to apply the saved selection. A successful save does not prove startup activation. An invalid existing file must be repaired manually. Concurrent saves use an exclusive temporary selection lock. If a service crashes during a save and leaves `config.json.lock`, stop all FOA services before removing that stale lock.

The command uses OVA's V2 TUI and RPC capabilities. If another plugin registers `/preset`, avoid enabling both competing commands; FOA does not arbitrate host command collisions. V1 can read the same file but does not expose this TUI command.

## Current implementation phase

Phase 5 (V2 activation exported; native E2E pending) — V2 Agent registration, ordered permissions, and optional inference gating use OVA. FOA rejects collisions visible during its preflight and audits the effective Agent definitions after setup, rolling back on mismatch. OpenCode owns concurrent cross-plugin registration, later transforms and reload ordering. FOA does not claim atomic host-wide Agent ownership. See `docs/opencode-v2-phase5-verification.md`.

The Version 3 production implementation contains only plugin/config validation, filesystem hierarchy compilation, OpenCode config integration, and the optional inference-only limiter. Former custom delegation, Task state, hierarchy scheduling, persistence, Host adapters, diagnostics, runtime databases, dynamic hierarchy prompt injection, legacy config loading, and `p-queue` are intentionally absent.

OpenCode remains the source of truth for Task/Session lifecycle, permission evaluation, child Sessions, cancellation, errors, history, recovery, and model/provider execution semantics.

## Checks

npm install
npm run check

`npm run check` runs TypeScript typechecking, the complete Node test suite, the Phase I cutover audit, and the Phase J final audit. The final audit enforces the approved host/adapter dependency names, package/lock consistency, private-import boundary, and forbidden runtime markers. The former 1,200-LOC hard ceiling has been removed.

openspec validate phase-0-opencode-v2-contract --type change --strict

Run `npm run probe:opencode-v2:auto` for a self-contained OpenCode 2 native registry/reload check. It builds FOA, creates a temporary three-level Agent preset and config, starts a dedicated localhost server on an available port with a temporary password, checks the real native API, and removes the temporary files and server. No persistent OpenCode config changes or model requests are made. It resolves `opencode` from PATH. On Windows it looks for `opencode.exe` and the native binary under the npm installation prefix or renamed local installation, bypassing command wrappers that can overwrite `XDG_CONFIG_HOME`; specify `--executable PATH` if installed elsewhere. Use `--no-reload` to skip the isolated-server reload check.

`npm run probe:opencode-v2 -- --url http://127.0.0.1:4096` remains available to inspect an existing configured server; it does not automatically install FOA. See `docs/opencode-v2-phase5-verification.md`. Native registry verification does not prove model inference, real delegation, or depth enforcement.

## OpenCode 1.18.25 contract verification

Phase G/H/J depend on OpenCode standard Task plus the public inference/tool/event hook surfaces. To verify the pinned host source contract against an OpenCode v1.18.25 checkout, run:

    npm run contract:opencode -- <path-to-opencode-source>

This verifier reads the actual OpenCode checkout; it does not simulate Task behavior inside FOA.
