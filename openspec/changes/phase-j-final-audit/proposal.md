## Why

Version 3 is feature-complete after Phase I except for the final requested Agent settings source-format compatibility. Phase J adds that compatibility without expanding the runtime dependency surface, then turns the canonical Definition of Done into a deterministic release gate so the thin-plugin boundary, dependency contract, production LOC ceiling, platform regressions, prompt stability, and OpenCode host contract remain explicit at completion.

## What Changes

- Archive Phase I and sync the enduring `cutover-boundary` capability spec.
- Accept `settings.jsonc` as the preferred Agent settings source while preserving strict `settings.json`, fail-closed parsing, and the existing hook-safe settings envelope.
- Add a final audit script that enforces the explicit public host/adapter production dependency contract, ~1,200 nonblank LOC hard ceiling, forbidden runtime/dynamic-injection markers, hot-reload absence, startup SDK re-entry absence, config-path resolution confinement, and public OpenCode import boundary.
- Add a Windows-only regression test for preserving an absolute drive-qualified OpenCode config path.
- Keep the existing symlink/junction rejection and prompt byte-stability tests in the full validation gate.
- Route the inference-only runtime hooks through `@t4lly/opencode-version-adapter` while keeping FOA config activation on the public v1 hook until the shared adapter can preserve the complete config contract.
- Keep OpenCode v2 explicitly unsupported rather than exporting a partial `setup` path.
- Keep the real OpenCode source verifier as the host contract check; no FOA Task simulator is introduced.

## Capabilities

### New Capabilities

- `final-audit`: Defines the deterministic Version 3 completion/release gate.

### Modified Capabilities

- `hierarchy-source-loader`: Adds deterministic `settings.jsonc > settings.json` source selection and JSONC syntax support without adding a production dependency.

## Impact

- Adds one small production JSONC normalizer plus hierarchy-loader source selection.
- Adds only `@t4lly/opencode-version-adapter@^0.1.0` as the compatibility dependency and adds no new FOA runtime hook semantics.
- `npm run check` now includes both cutover and final audits.
