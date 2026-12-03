import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import test from "node:test";

const packageJson = JSON.parse(await readFile(new URL("../package.json", import.meta.url), "utf8"));

test("cutover audit rejects no legacy runtime surface in the current tree", () => {
  const result = spawnSync(process.execPath, ["scripts/audit-cutover.mjs"], {
    cwd: new URL("..", import.meta.url),
    encoding: "utf8",
  });

  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(result.stdout, /cutover audit: PASS/);
});

test("production dependencies remain limited to the public host contract and version adapter", () => {
  assert.deepEqual(Object.keys(packageJson.dependencies).sort(), [
    "@opencode-ai/plugin",
    "@t4lly/opencode-version-adapter",
  ]);
  assert.equal(packageJson.dependencies["@opencode-ai/plugin"], "*");
  // The final audit validates the adapter range against the resolved lockfile version.
  assert.equal(typeof packageJson.dependencies["@t4lly/opencode-version-adapter"], "string");
  assert.ok(packageJson.dependencies["@t4lly/opencode-version-adapter"].trim());
});
