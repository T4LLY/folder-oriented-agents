import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

import plugin, { FolderOrientedAgentsError } from "../dist/index.js";

test("exports a loadable OpenCode plugin with no hooks in Phase A", async () => {
  assert.equal(typeof plugin, "function");
  assert.deepEqual(await plugin({}), {});
});

test("exports the minimal typed error helper", () => {
  const cause = new Error("cause");
  const error = new FolderOrientedAgentsError("failure", { cause });

  assert.equal(error.name, "FolderOrientedAgentsError");
  assert.equal(error.message, "failure");
  assert.equal(error.cause, cause);
});

test("does not create forbidden runtime subsystem directories", () => {
  for (const directory of [
    "src/delegation",
    "src/scheduler",
    "src/task",
    "src/persistence",
    "src/host",
    "src/runtime",
  ]) {
    assert.equal(existsSync(directory), false, `${directory} must not exist`);
  }
});

test("keeps the production dependency surface minimal", () => {
  const packageJson = JSON.parse(readFileSync("package.json", "utf8"));

  assert.deepEqual(packageJson.dependencies, {
    "@opencode-ai/plugin": "1.18.25",
  });
  assert.equal("p-queue" in packageJson.dependencies, false);
});
