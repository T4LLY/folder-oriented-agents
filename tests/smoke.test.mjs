import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

import plugin, { FolderOrientedAgentsError } from "../dist/index.js";

function createClient({ config = "/opencode/config", pathError, logError } = {}) {
  const logs = [];
  let pathCalls = 0;

  return {
    logs,
    get pathCalls() {
      return pathCalls;
    },
    client: {
      path: {
        async get() {
          pathCalls += 1;
          if (pathError) throw pathError;
          return {
            state: "/opencode/state",
            config,
            worktree: "/project",
            directory: "/project",
          };
        },
      },
      app: {
        async log(entry) {
          if (logError) throw logError;
          logs.push(entry);
        },
      },
    },
  };
}

test("exports a loadable OpenCode plugin with no runtime hooks in Phase B", async () => {
  const fake = createClient();

  assert.equal(typeof plugin, "function");
  assert.deepEqual(await plugin({ client: fake.client }), {});
  assert.equal(fake.pathCalls, 1);
});

test("invalid options fail closed before path discovery", async () => {
  const fake = createClient();

  assert.deepEqual(await plugin({ client: fake.client }, { configDir: "/legacy" }), {});
  assert.equal(fake.pathCalls, 0);
  assert.equal(fake.logs.at(-1)?.body.level, "error");
});

test("path API failure leaves the plugin inert and logs the failure", async () => {
  const fake = createClient({ pathError: new Error("path unavailable") });

  assert.deepEqual(await plugin({ client: fake.client }), {});
  assert.equal(fake.pathCalls, 1);
  assert.equal(fake.logs.at(-1)?.body.level, "error");
  assert.match(fake.logs.at(-1)?.body.message ?? "", /inactive/);
});

test("logging failure cannot make an inactive plugin fail open or reject", async () => {
  const fake = createClient({
    pathError: new Error("path unavailable"),
    logError: new Error("log unavailable"),
  });

  assert.deepEqual(await plugin({ client: fake.client }), {});
  assert.equal(fake.pathCalls, 1);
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
