import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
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
            data: {
              state: "/opencode/state",
              config,
              worktree: "/project",
              directory: "/project",
            },
            request: {},
            response: {},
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

async function createPresetConfig() {
  const base = await mkdtemp(join(tmpdir(), "foa-phase-c-plugin-"));
  const config = join(base, "config");
  const root = join(config, "folder-oriented-agents", "presets", "default", "orchestrator");
  await mkdir(root, { recursive: true });
  await writeFile(join(root, "agent.md"), "root prompt\n", "utf8");
  await writeFile(join(root, "settings.json"), "{}\n", "utf8");
  return { base, config };
}

test("returns only the config hook when Phase H parallel policy is omitted", async () => {
  const fixture = await createPresetConfig();
  try {
    const fake = createClient({ config: fixture.config });

    assert.equal(typeof plugin, "function");
    const hooks = await plugin({ client: fake.client });
    assert.deepEqual(Object.keys(hooks), ["config"]);
    assert.equal(typeof hooks.config, "function");
    assert.equal(fake.pathCalls, 1);
    assert.equal(fake.logs.at(-1)?.body.level, "debug");
    assert.match(fake.logs.at(-1)?.body.message ?? "", /startup preflight ready/);

    const config = {};
    await hooks.config(config);
    assert.equal(config.agent.orchestrator.mode, "primary");
    assert.equal(config.agent.orchestrator.prompt, "root prompt");
    assert.deepEqual(config.agent.orchestrator.permission.task, { "*": "deny" });
    assert.equal(config.subagent_depth, 1);
    assert.equal(fake.logs.at(-1)?.body.level, "info");
    assert.match(fake.logs.at(-1)?.body.message ?? "", /activation completed/);
  } finally {
    await rm(fixture.base, { recursive: true, force: true });
  }
});

test("config collision leaves host config unchanged and logs inactive", async () => {
  const fixture = await createPresetConfig();
  try {
    const fake = createClient({ config: fixture.config });
    const hooks = await plugin({ client: fake.client });
    const existingAgent = { orchestrator: { prompt: "user-owned" } };
    const config = { agent: existingAgent, subagent_depth: 9 };

    await hooks.config(config);

    assert.equal(config.agent, existingAgent);
    assert.equal(config.subagent_depth, 9);
    assert.equal(fake.logs.at(-1)?.body.level, "error");
    assert.match(fake.logs.at(-1)?.body.message ?? "", /inactive/);
  } finally {
    await rm(fixture.base, { recursive: true, force: true });
  }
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

test("hierarchy failure leaves the plugin inert and logs the failure", async () => {
  const base = await mkdtemp(join(tmpdir(), "foa-phase-c-missing-"));
  try {
    const fake = createClient({ config: join(base, "config") });

    assert.deepEqual(await plugin({ client: fake.client }), {});
    assert.equal(fake.logs.at(-1)?.body.level, "error");
    assert.match(fake.logs.at(-1)?.body.message ?? "", /inactive/);
  } finally {
    await rm(base, { recursive: true, force: true });
  }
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

test("parallel policy exposes gated resource hooks and releases before nested Task inference", async () => {
  const fixture = await createPresetConfig();
  try {
    const fake = createClient({ config: fixture.config });
    const hooks = await plugin(
      { client: fake.client },
      { parallel: { default: 1 } },
    );

    assert.deepEqual(Object.keys(hooks), [
      "config",
      "chat.params",
      "tool.execute.before",
      "event",
      "dispose",
    ]);

    const model = { id: "gpt-5.6-sol", providerID: "openai" };
    const beforeActivation = hooks["chat.params"](
      { sessionID: "before", agent: "orchestrator", model, provider: {}, message: {} },
      {},
    );
    await beforeActivation;

    const config = {};
    await hooks.config(config);

    await hooks["chat.params"](
      { sessionID: "parent", agent: "orchestrator", model, provider: {}, message: {} },
      {},
    );
    const child = hooks["chat.params"](
      { sessionID: "child", agent: "orchestrator", model, provider: {}, message: {} },
      {},
    );
    let childSettled = false;
    void child.then(() => {
      childSettled = true;
    });
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(childSettled, false);

    await hooks["tool.execute.before"](
      { tool: "task", sessionID: "parent", callID: "task-call" },
      { args: {} },
    );
    await child;
    await hooks.event({ event: { type: "session.idle", properties: { sessionID: "child" } } });
    await hooks.dispose();
  } finally {
    await rm(fixture.base, { recursive: true, force: true });
  }
});

test("Phase F collision keeps Phase H resource hooks inactive", async () => {
  const fixture = await createPresetConfig();
  try {
    const fake = createClient({ config: fixture.config });
    const hooks = await plugin(
      { client: fake.client },
      { parallel: { default: 1 } },
    );

    const config = { agent: { orchestrator: { prompt: "owned" } } };
    await hooks.config(config);

    const model = { id: "gpt-5.6-sol", providerID: "openai" };
    await hooks["chat.params"](
      { sessionID: "one", agent: "orchestrator", model, provider: {}, message: {} },
      {},
    );
    await hooks["chat.params"](
      { sessionID: "two", agent: "orchestrator", model, provider: {}, message: {} },
      {},
    );
    await hooks.dispose();
  } finally {
    await rm(fixture.base, { recursive: true, force: true });
  }
});
