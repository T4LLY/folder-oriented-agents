## Why

Version 3 is feature-complete after Phase I. Phase J turns the canonical Definition of Done into a deterministic release gate so the thin-plugin boundary, dependency contract, production LOC ceiling, platform regressions, prompt stability, and OpenCode host contract remain explicit at completion.

## What Changes

- Archive Phase I and sync the enduring `cutover-boundary` capability spec.
- Add a final audit script that enforces the version-agnostic production dependency contract, ~1,200 nonblank LOC hard ceiling, forbidden runtime/dynamic-injection markers, hot-reload absence, startup SDK re-entry absence, config-path resolution confinement, and public OpenCode import boundary.
- Add a Windows-only regression test for preserving an absolute drive-qualified OpenCode config path.
- Keep the existing symlink/junction rejection and prompt byte-stability tests in the full validation gate.
- Keep the real OpenCode source verifier as the version-agnostic host contract check; no FOA Task simulator is introduced.

## Capabilities

### New Capabilities

- `final-audit`: Defines the deterministic Version 3 completion/release gate.

### Modified Capabilities

- None. Phase J audits existing semantics rather than adding runtime behavior.

## Impact

- Adds one validation-only audit script and no production source file.
- Adds no production dependency and no new runtime hook.
- `npm run check` now includes both cutover and final audits.
