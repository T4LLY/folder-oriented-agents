import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import pluginModule, { FolderOrientedAgentsError } from "../dist/index.js";

const plugin = pluginModule.server;

function createClient({ logError } = {}) {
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
          throw new Error("client.path.get() must not be called during plugin startup");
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
  const base = await mkdtemp(join(tmpdir(), "foa-plugin-"));
  const xdgConfigHome = join(base, "xdg");
  const config = join(xdgConfigHome, "opencode");
  const root = join(config, "folder-oriented-agents", "presets", "default", "orchestrator");
  await mkdir(root, { recursive: true });
  await writeFile(join(root, "agent.md"), "root prompt\n", "utf8");
  await writeFile(join(root, "settings.json"), "{}\n", "utf8");
  return { base, xdgConfigHome };
}

async function withXdgConfig(xdgConfigHome, run) {
  const previous = process.env.XDG_CONFIG_HOME;
  process.env.XDG_CONFIG_HOME = xdgConfigHome;
  try {
    return await run();
  } finally {
    if (previous === undefined) delete process.env.XDG_CONFIG_HOME;
    else process.env.XDG_CONFIG_HOME = previous;
  }
}

test("exports the OpenCode PluginModule entrypoint and loads without startup SDK calls", async () => {
  const fixture = await createPresetConfig();
  try {
    await withXdgConfig(fixture.xdgConfigHome, async () => {
      const fake = createClient();

      assert.equal(pluginModule.id, "folder-oriented-agents");
      assert.equal(typeof plugin, "function");
      assert.equal(typeof pluginModule.setup, "function");
      const hooks = await plugin({ client: fake.client });
      assert.deepEqual(Object.keys(hooks), ["config"]);
      assert.equal(typeof hooks.config, "function");
      assert.equal(fake.pathCalls, 0);
      assert.deepEqual(fake.logs, []);

      const config = {};
      await hooks.config(config);
      assert.equal(config.agent.orchestrator.mode, "primary");
      assert.equal(config.agent.orchestrator.prompt, "root prompt");
      assert.deepEqual(config.agent.orchestrator.permission.task, { "*": "deny" });
      assert.equal(Object.hasOwn(config, "subagent_depth"), false);
      assert.equal(fake.pathCalls, 0);
      assert.deepEqual(fake.logs, []);
    });
  } finally {
    await rm(fixture.base, { recursive: true, force: true });
  }
});

test("config collision rejects, leaves host config unchanged, and keeps hooks inactive", async () => {
  const fixture = await createPresetConfig();
  try {
    await withXdgConfig(fixture.xdgConfigHome, async () => {
      const fake = createClient();
      const hooks = await plugin({ client: fake.client });
      const existingAgent = { orchestrator: { prompt: "user-owned" } };
      const config = { agent: existingAgent, subagent_depth: 9 };

      await assert.rejects(() => hooks.config(config), /already exists|collision/i);

      assert.equal(config.agent, existingAgent);
      assert.equal(config.subagent_depth, 9);
      assert.equal(fake.pathCalls, 0);
      assert.deepEqual(fake.logs, []);
    });
  } finally {
    await rm(fixture.base, { recursive: true, force: true });
  }
});

test("invalid options reject before filesystem or SDK startup work", async () => {
  const fake = createClient();

  await assert.rejects(() => plugin({ client: fake.client }, { configDir: "/legacy" }), /unknown field/);
  assert.equal(fake.pathCalls, 0);
  assert.deepEqual(fake.logs, []);
});

test("a throwing client.path.get cannot block startup because startup never calls it", async () => {
  const fixture = await createPresetConfig();
  try {
    await withXdgConfig(fixture.xdgConfigHome, async () => {
      const fake = createClient();
      const hooks = await plugin({ client: fake.client });

      assert.equal(typeof hooks.config, "function");
      assert.equal(fake.pathCalls, 0);
    });
  } finally {
    await rm(fixture.base, { recursive: true, force: true });
  }
});

test("hierarchy failure rejects startup without SDK logging re-entry", async () => {
  const base = await mkdtemp(join(tmpdir(), "foa-missing-"));
  try {
    const fake = createClient();
    await withXdgConfig(join(base, "xdg"), async () => {
      await assert.rejects(() => plugin({ client: fake.client }), /Root Agent directory does not exist|Preset is not an ordinary direct-child directory|Preset directory could not be listed/);
    });
    assert.equal(fake.pathCalls, 0);
    assert.deepEqual(fake.logs, []);
  } finally {
    await rm(base, { recursive: true, force: true });
  }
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

  assert.deepEqual(Object.keys(packageJson.dependencies).sort(), [
    "@opencode-ai/plugin",
    "@t4lly/opencode-version-adapter",
  ]);
  assert.equal(packageJson.dependencies["@opencode-ai/plugin"], "*");
  // The final audit validates the adapter range against the resolved lockfile version.
  assert.equal(typeof packageJson.dependencies["@t4lly/opencode-version-adapter"], "string");
  assert.ok(packageJson.dependencies["@t4lly/opencode-version-adapter"].trim());
  assert.equal("p-queue" in packageJson.dependencies, false);
});

test("built plugin imports only the approved runtime adapter", () => {
  const files = [];
  const collect = (directory) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) collect(path);
      else if (entry.isFile() && entry.name.endsWith(".js")) files.push(path);
    }
  };
  collect("dist");

  const thirdParty = [];
  const importPattern = /(?:from\s+|import\s*\()\s*["']([^"']+)["']/g;
  for (const file of files) {
    const source = readFileSync(file, "utf8");
    for (const match of source.matchAll(importPattern)) {
      const specifier = match[1];
      if (!specifier.startsWith(".") && !specifier.startsWith("node:")) thirdParty.push([file, specifier]);
    }
  }
  assert.deepEqual(thirdParty, [
    [join("dist", "opencode", "plugin.js"), "@t4lly/opencode-version-adapter"],
    [join("dist", "opencode", "v2-plugin.js"), "@t4lly/opencode-version-adapter"],
    [join("dist", "tui.js"), "@t4lly/opencode-version-adapter/tui"],
  ]);
});

test("parallel policy exposes gated resource hooks and releases before nested Task inference", async () => {
  const fixture = await createPresetConfig();
  try {
    await withXdgConfig(fixture.xdgConfigHome, async () => {
      const fake = createClient();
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
      assert.equal(fake.pathCalls, 0);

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
    });
  } finally {
    await rm(fixture.base, { recursive: true, force: true });
  }
});

test("config collision keeps parallel resource hooks inactive", async () => {
  const fixture = await createPresetConfig();
  try {
    await withXdgConfig(fixture.xdgConfigHome, async () => {
      const fake = createClient();
      const hooks = await plugin(
        { client: fake.client },
        { parallel: { default: 1 } },
      );

      const config = { agent: { orchestrator: { prompt: "owned" } } };
      await assert.rejects(() => hooks.config(config), /already exists|collision/i);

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
    });
  } finally {
    await rm(fixture.base, { recursive: true, force: true });
  }
});


test("V1 startup honors the saved preset over plugin options without creating runtime state", async () => {
  const fixture = await createPresetConfig();
  try {
    await withXdgConfig(fixture.xdgConfigHome, async () => {
      const root = join(fixture.xdgConfigHome, "opencode", "folder-oriented-agents");
      const candidate = join(root, "presets", "coding", "orchestrator");
      await mkdir(candidate, { recursive: true });
      await writeFile(join(candidate, "agent.md"), "coding prompt");
      await writeFile(join(candidate, "settings.json"), "{}");
      const file = join(root, "config.json");
      await writeFile(file, '{"preset":"coding"}');
      const fake = createClient();
      const hooks = await plugin({ client: fake.client }, { preset: "default" });
      const config = {};
      await hooks.config(config);
      assert.equal(config.agent.orchestrator.prompt, "coding prompt");
      assert.equal(readFileSync(file, "utf8"), '{"preset":"coding"}');
      assert.equal(fake.pathCalls, 0);
    });
  } finally { await rm(fixture.base, { recursive: true, force: true }); }
});
