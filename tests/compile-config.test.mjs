import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { resolvePresetPaths } from "../dist/config/preset.js";
import { compileHierarchyPrompts } from "../dist/hierarchy/compiler.js";
import { loadHierarchy } from "../dist/hierarchy/loader.js";
import {
  compileOpenCodeAgent,
  installOpenCodeConfig,
  OPENCODE_BUILTIN_AGENT_IDS,
  planOpenCodeConfig,
} from "../dist/opencode/compile-config.js";

async function createFixture(rootSettings = {}) {
  const base = await mkdtemp(join(tmpdir(), "foa-phase-f-"));
  const paths = resolvePresetPaths(join(base, "opencode-config"), "default");
  await mkdir(paths.orchestratorRoot, { recursive: true });
  await writeFile(join(paths.orchestratorRoot, "agent.md"), "root prompt\n", "utf8");
  await writeFile(join(paths.orchestratorRoot, "settings.json"), `${JSON.stringify(rootSettings)}\n`, "utf8");
  return { base, paths };
}

async function addChild(parentDirectory, id, { settings = {}, parent = `${id} routing\n` } = {}) {
  const directory = join(parentDirectory, id);
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, "agent.md"), `${id} prompt\n`, "utf8");
  await writeFile(join(directory, "description.md"), `${id} description\n`, "utf8");
  await writeFile(join(directory, "parent.md"), parent, "utf8");
  await writeFile(join(directory, "settings.json"), `${JSON.stringify(settings)}\n`, "utf8");
  return directory;
}

async function compiledFixture(rootSettings, configure) {
  const fixture = await createFixture(rootSettings);
  try {
    await configure?.(fixture.paths);
    return {
      fixture,
      compiled: compileHierarchyPrompts(await loadHierarchy(fixture.paths.orchestratorRoot)),
    };
  } catch (error) {
    await rm(fixture.base, { recursive: true, force: true });
    throw error;
  }
}

async function cleanup(result) {
  await rm(result.fixture.base, { recursive: true, force: true });
}

test("compiles known settings, defaults modes, descriptions, and direct-child task permission", async () => {
  const result = await compiledFixture(
    {
      model: "openai/gpt-5.6-sol",
      variant: "high",
      temperature: 0.2,
      top_p: 0.8,
      hidden: false,
      color: "primary",
      steps: 12,
      options: { reasoningEffort: "high" },
      permission: {
        bash: "deny",
        read: { "*": "allow" },
      },
    },
    async (paths) => {
      const explorer = await addChild(paths.orchestratorRoot, "worker", { settings: { mode: "all" } });
      await addChild(explorer, "tracer");
      await addChild(paths.orchestratorRoot, "fixer");
    },
  );

  try {
    const config = { agent: { existing: { prompt: "keep" } }, subagent_depth: 1 };
    installOpenCodeConfig(config, result.compiled);

    assert.deepEqual(config.agent.existing, { prompt: "keep" });
    assert.deepEqual(config.agent.orchestrator, {
      model: "openai/gpt-5.6-sol",
      variant: "high",
      temperature: 0.2,
      top_p: 0.8,
      hidden: false,
      color: "primary",
      steps: 12,
      options: { reasoningEffort: "high" },
      mode: "primary",
      prompt: "root prompt\n\nfixer routing\n\nworker routing",
      permission: {
        bash: "deny",
        read: { "*": "allow" },
        task: {
          "*": "deny",
          fixer: "allow",
          worker: "allow",
        },
      },
    });
    assert.equal(Object.hasOwn(config.agent.orchestrator, "description"), false);

    assert.equal(config.agent.worker.mode, "all");
    assert.equal(config.agent.worker.description, "worker description");
    assert.deepEqual(config.agent.worker.permission.task, {
      "*": "deny",
      tracer: "allow",
    });
    assert.equal(config.agent.tracer.mode, "subagent");
    assert.deepEqual(config.agent.tracer.permission.task, { "*": "deny" });
    assert.equal(config.subagent_depth, 1);
  } finally {
    await cleanup(result);
  }
});

test("preserves explicit modes regardless of hierarchy position", async () => {
  const result = await compiledFixture({ mode: "subagent" }, async (paths) => {
    await addChild(paths.orchestratorRoot, "worker", { settings: { mode: "primary" } });
  });
  try {
    const config = {};
    installOpenCodeConfig(config, result.compiled);
    assert.equal(config.agent.orchestrator.mode, "subagent");
    assert.equal(config.agent.worker.mode, "primary");
    assert.deepEqual(config.agent.orchestrator.permission.task, { "*": "deny", worker: "allow" });
  } finally {
    await cleanup(result);
  }
});

test("normalizes scalar OpenCode permission action only as needed to add generated task policy", async () => {
  const result = await compiledFixture({ permission: "deny" });
  try {
    assert.deepEqual(compileOpenCodeAgent(result.compiled.root).permission, {
      "*": "deny",
      task: { "*": "deny" },
    });
  } finally {
    await cleanup(result);
  }
});

test("never sets, raises, or removes host-owned subagent_depth", async () => {
  const result = await compiledFixture({}, async (paths) => {
    const child = await addChild(paths.orchestratorRoot, "child");
    await addChild(child, "leaf");
  });

  try {
    const larger = { subagent_depth: 5 };
    installOpenCodeConfig(larger, result.compiled);
    assert.equal(larger.subagent_depth, 5);

    const smaller = { subagent_depth: 0 };
    installOpenCodeConfig(smaller, result.compiled);
    assert.equal(smaller.subagent_depth, 0);

    const absent = {};
    installOpenCodeConfig(absent, result.compiled);
    assert.equal(Object.hasOwn(absent, "subagent_depth"), false);
  } finally {
    await cleanup(result);
  }
});

test("rejects existing user Agent collision before any config mutation", async () => {
  const result = await compiledFixture({});
  try {
    const existingAgent = { orchestrator: { prompt: "user-owned" }, other: { prompt: "keep" } };
    const config = { agent: existingAgent, subagent_depth: 7 };

    assert.throws(() => installOpenCodeConfig(config, result.compiled), /FOA Agent collision: orchestrator/);
    assert.equal(config.agent, existingAgent);
    assert.deepEqual(config.agent, {
      orchestrator: { prompt: "user-owned" },
      other: { prompt: "keep" },
    });
    assert.equal(config.subagent_depth, 7);
  } finally {
    await cleanup(result);
  }
});

test("rejects every reserved OpenCode built-in Agent ID as an FOA collision", async () => {
  for (const id of OPENCODE_BUILTIN_AGENT_IDS) {
    if (id === "orchestrator") continue;
    const result = await compiledFixture({}, async (paths) => {
      await addChild(paths.orchestratorRoot, id);
    });
    try {
      assert.throws(() => planOpenCodeConfig({}, result.compiled), new RegExp(`FOA Agent collision: ${id}`));
    } finally {
      await cleanup(result);
    }
  }
});

test("allows an Agent ID that matches a tool name because namespaces are separate", async () => {
  const result = await compiledFixture({}, async (paths) => {
    await addChild(paths.orchestratorRoot, "task");
  });
  try {
    const plan = planOpenCodeConfig({}, result.compiled);
    assert.equal(plan.agent.task?.mode, "subagent");
    assert.deepEqual(plan.agent.orchestrator?.permission.task, {
      "*": "deny",
      task: "allow",
    });
  } finally {
    await cleanup(result);
  }
});

test("planning is side-effect free and returns a complete next config snapshot", async () => {
  const result = await compiledFixture({}, async (paths) => {
    await addChild(paths.orchestratorRoot, "worker");
  });
  try {
    const config = { agent: { user: { mode: "all" } }, subagent_depth: 4 };
    const before = structuredClone(config);
    const plan = planOpenCodeConfig(config, result.compiled);

    assert.deepEqual(config, before);
    assert.equal(Object.hasOwn(plan, "subagentDepth"), false);
    assert.deepEqual(Object.keys(plan.agent), ["user", "orchestrator", "worker"]);
  } finally {
    await cleanup(result);
  }
});

test("V1 registers prototype-like Agent IDs as own data properties", async () => {
  const result = await compiledFixture({}, async (paths) => {
    for (const id of ["__proto__", "constructor", "__"]) await addChild(paths.orchestratorRoot, id);
  });
  try {
    const config = { agent: { existing: { prompt: "keep" } } };
    installOpenCodeConfig(config, result.compiled);
    assert.equal(Object.getPrototypeOf(config.agent), Object.prototype);
    for (const id of ["__proto__", "constructor", "__"]) {
      assert.equal(Object.hasOwn(config.agent, id), true);
      assert.equal(config.agent[id].prompt, `${id} prompt`);
      assert.equal(config.agent.orchestrator.permission.task[id], "allow");
    }
    assert.deepEqual(config.agent.existing, { prompt: "keep" });
    assert.equal(Object.hasOwn(JSON.parse(JSON.stringify(config.agent)), "__proto__"), true);
    assert.throws(() => installOpenCodeConfig({ agent: JSON.parse('{"__proto__":{}}') }, result.compiled), /FOA Agent collision: __proto__/);
  } finally {
    await cleanup(result);
  }
});
