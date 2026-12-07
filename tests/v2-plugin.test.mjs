import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import plugin from "../dist/index.js";
import { prepareV2Setup } from "../dist/opencode/v2-plugin.js";

async function fixture(run) {
  const base = await mkdtemp(join(tmpdir(), "foa-v2-plugin-"));
  const previous = process.env.XDG_CONFIG_HOME;
  const root = join(base, "opencode", "folder-oriented-agents", "presets", "default", "orchestrator");
  try {
    process.env.XDG_CONFIG_HOME = base;
    await mkdir(join(root, "child"), { recursive: true });
    await writeFile(join(root, "agent.md"), "orchestrator prompt\n");
    await writeFile(join(root, "settings.json"), '{}\n');
    await writeFile(join(root, "child", "agent.md"), "child prompt\n");
    await writeFile(join(root, "child", "parent.md"), "route to child\n");
    await writeFile(join(root, "child", "description.md"), "child description\n");
    await writeFile(join(root, "child", "settings.json"), '{}\n');
    return await run();
  } finally {
    if (previous === undefined) delete process.env.XDG_CONFIG_HOME;
    else process.env.XDG_CONFIG_HOME = previous;
    await rm(base, { recursive: true, force: true });
  }
}

function host({ existing = [], failAtTransform = 0, options } = {}) {
  const agents = new Map(existing.map((id) => [id, defaultAgent(id)]));
  const calls = { installs: 0, disposed: 0, sessionHooks: new Map(), toolHooks: new Map() };
  const editor = {
    get: (id) => agents.get(id),
    list: () => [...agents.values()],
    default() {},
    update(id, change) {
      const item = agents.get(id) ?? defaultAgent(id);
      agents.set(id, item);
      change(item);
    },
    remove: (id) => agents.delete(id),
  };
  return {
    options,
    agents,
    calls,
    agent: {
      async list() {
        return { location: { directory: "/tmp", project: { id: "p", directory: "/tmp", canonical: "/tmp" } }, data: [...agents.values()] };
      },
      async transform(change) {
        calls.installs++;
        if (calls.installs === failAtTransform) throw Error("forced transform rejection");
        const snapshot = new Map([...agents].map(([id, item]) => [id, structuredClone(item)]));
        change(editor);
        return {
          async dispose() {
            calls.disposed++;
            agents.clear();
            for (const [id, item] of snapshot) agents.set(id, item);
          },
        };
      },
    },
    session: {
      async hook(name, callback) {
        calls.sessionHooks.set(name, callback);
        return { async dispose() { calls.sessionHooks.delete(name); } };
      },
    },
    tool: {
      async hook(name, callback) {
        calls.toolHooks.set(name, callback);
        return { async dispose() { calls.toolHooks.delete(name); } };
      },
    },
    event: {
      subscribe() {
        return { async *[Symbol.asyncIterator]() {} };
      },
    },
  };
}

function defaultAgent(id) {
  return { id, request: { settings: {}, headers: {}, body: {} }, mode: "primary", hidden: false, permissions: [] };
}

function request(sessionID, agent = "orchestrator") {
  return { sessionID, agent, model: { providerID: "openai", id: "m" } };
}

async function pending(promise) {
  let done = false;
  void promise.then(() => { done = true; }, () => { done = true; });
  await new Promise((resolve) => setImmediate(resolve));
  return !done;
}

test("V2 setup is exported through the same module as V1 server", () => {
  assert.equal(typeof plugin.setup, "function");
  assert.equal(typeof plugin.server, "function");
  assert.equal(plugin.setup, prepareV2Setup);
});

test("V2 setup installs registration before ordered topology permissions, then disposes", () => fixture(async () => {
  const ctx = host();
  const cleanup = await plugin.setup(ctx);
  assert.equal(ctx.calls.installs, 2);
  assert.deepEqual([...ctx.agents.keys()], ["orchestrator", "child"]);
  assert.equal(ctx.agents.get("orchestrator").system, "orchestrator prompt\n\nroute to child");
  assert.deepEqual(ctx.agents.get("orchestrator").permissions.filter((rule) => rule.action === "subagent"), [
    { action: "subagent", resource: "*", effect: "deny" },
    { action: "subagent", resource: "child", effect: "allow" },
  ]);
  assert.deepEqual(ctx.agents.get("child").permissions.filter((rule) => rule.action === "subagent"), [
    { action: "subagent", resource: "*", effect: "deny" },
  ]);
  await cleanup();
  assert.equal(ctx.agents.size, 0);
  assert.equal(ctx.calls.disposed, 2);
}));

test("existing Agent collision fails before mutation", () => fixture(async () => {
  const ctx = host({ existing: ["orchestrator"] });
  await assert.rejects(prepareV2Setup(ctx), (error) => {
    assert.match(error.message, /adapter setup failed/);
    assert.match(error.cause?.message ?? "", /collision: orchestrator/);
    return true;
  });
  assert.deepEqual([...ctx.agents.keys()], ["orchestrator"]);
  assert.equal(ctx.calls.installs, 0);
}));

test("permission transform setup failure disposes prior registration", () => fixture(async () => {
  const ctx = host({ failAtTransform: 2 });
  await assert.rejects(prepareV2Setup(ctx), (error) => {
    assert.match(error.cause?.message ?? "", /forced transform rejection/);
    return true;
  });
  assert.equal(ctx.agents.size, 0);
  assert.equal(ctx.calls.installs, 2);
  assert.equal(ctx.calls.disposed, 1);
}));

test("V2 model.request gate blocks until tool execute.before and is removed on disposal", () => fixture(async () => {
  const ctx = host({ options: { parallel: { default: 1 } } });
  const cleanup = await prepareV2Setup(ctx);
  const gate = ctx.calls.sessionHooks.get("model.request");
  const before = ctx.calls.toolHooks.get("execute.before");
  assert.equal(typeof gate, "function");
  assert.equal(typeof before, "function");
  await gate(request("first"));
  const second = gate(request("second", "child"));
  assert.equal(await pending(second), true);
  await before({ sessionID: "first", tool: "subagent", id: "call" });
  await second;
  await before({ sessionID: "second", tool: "read", id: "other" });
  await cleanup();
  assert.equal(ctx.calls.sessionHooks.size, 0);
  assert.equal(ctx.calls.toolHooks.size, 0);
  assert.equal(ctx.calls.disposed, 2);
}));

test("unavailable V2 inference hook rolls back Agents and leaves no live hooks", () => fixture(async () => {
  const ctx = host({ options: { parallel: { default: 1 } } });
  delete ctx.session;
  await assert.rejects(prepareV2Setup(ctx), (error) => {
    assert.match(error.cause?.message ?? "", /model-request gating/);
    return true;
  });
  assert.equal(ctx.agents.size, 0);
  assert.equal(ctx.calls.disposed, 2);
  assert.equal(ctx.calls.toolHooks.size, 0);
}));


test("post-install audit refuses permission tampering and rolls back both transforms", () => fixture(async () => {
  const ctx = host();
  const register = ctx.agent.transform;
  ctx.agent.transform = async (change) => {
    const handle = await register(change);
    if (ctx.calls.installs === 2) {
      ctx.agents.get("orchestrator").permissions.push({ action: "subagent", resource: "*", effect: "allow" });
    }
    return handle;
  };
  await assert.rejects(prepareV2Setup(ctx), /changed or missing permission suffix/);
  assert.equal(ctx.agents.size, 0);
  assert.equal(ctx.calls.disposed, 2);
}));

test("post-install audit tolerates unrelated host permissions after FOA delegation", () => fixture(async () => {
  const ctx = host();
  const register = ctx.agent.transform;
  ctx.agent.transform = async (change) => {
    const handle = await register(change);
    if (ctx.calls.installs === 2) {
      ctx.agents.get("orchestrator").permissions.push({ action: "read", resource: "*", effect: "ask" });
    }
    return handle;
  };
  const cleanup = await prepareV2Setup(ctx);
  assert.equal(ctx.agents.get("orchestrator").permissions.at(-1).action, "read");
  await cleanup();
  assert.equal(ctx.agents.size, 0);
}));

test("post-install audit rejects later wildcard permission escalation", () => fixture(async () => {
  const ctx = host();
  const register = ctx.agent.transform;
  ctx.agent.transform = async (change) => {
    const handle = await register(change);
    if (ctx.calls.installs === 2) {
      ctx.agents.get("orchestrator").permissions.push({ action: "*", resource: "*", effect: "allow" });
    }
    return handle;
  };
  await assert.rejects(prepareV2Setup(ctx), (error) => {
    assert.match(error.message, /changed or missing permission suffix for orchestrator/);
    assert.match(error.message, /observed=/);
    return true;
  });
  assert.equal(ctx.agents.size, 0);
  assert.equal(ctx.calls.disposed, 2);
}));

test("post-install audit refuses changed Agent identity and rolls back", () => fixture(async () => {
  const ctx = host();
  const register = ctx.agent.transform;
  ctx.agent.transform = async (change) => {
    const handle = await register(change);
    if (ctx.calls.installs === 2) ctx.agents.get("child").system = "hijacked";
    return handle;
  };
  await assert.rejects(prepareV2Setup(ctx), /changed mode or prompt for child/);
  assert.equal(ctx.agents.size, 0);
  assert.equal(ctx.calls.disposed, 2);
}));

test("early Agent list cannot detect an Agent inserted before registration transform", () => fixture(async () => {
  const ctx = host();
  let first = true;
  const register = ctx.agent.transform;
  ctx.agent.transform = async (change) => {
    if (first) {
      first = false;
      ctx.agents.set("orchestrator", defaultAgent("orchestrator"));
    }
    return register(change);
  };
  const cleanup = await prepareV2Setup(ctx);
  // OpenCode owns cross-plugin transform arbitration. The local activation
  // audit checks resulting state, not the origin of an overwritten identity.
  assert.equal(ctx.agents.get("orchestrator").system, "orchestrator prompt\n\nroute to child");
  assert.equal(typeof plugin.setup, "function");
  await cleanup();
}));

test("saved preset affects only fresh V2 activation, not the running registry", () => fixture(async () => {
  const root = join(process.env.XDG_CONFIG_HOME, "opencode", "folder-oriented-agents");
  const candidate = join(root, "presets", "coding", "orchestrator");
  await mkdir(candidate, { recursive: true });
  await writeFile(join(candidate, "agent.md"), "coding prompt");
  await writeFile(join(candidate, "settings.json"), "{}");
  const ctx = host();
  let handlers;
  ctx.rpc = { async register(_definition, callbacks) {
    handlers = callbacks;
    return { async dispose() {}, events: { async emit() {} } };
  } };
  const cleanup = await prepareV2Setup(ctx);
  try {
    const list = await handlers.list({});
    assert.equal(list.active, "default");
    const result = await handlers.save({ generation: list.generation, preset: "coding" });
    assert.equal(result.ok, true, result.message);
    assert.deepEqual([...ctx.agents.keys()], ["orchestrator", "child"]);
  } finally { await cleanup(); }
  const next = host({ options: { preset: "default" } });
  const dispose = await prepareV2Setup(next);
  try {
    assert.deepEqual([...next.agents.keys()], ["orchestrator"]);
    assert.equal(next.agents.get("orchestrator").system, "coding prompt");
  } finally { await dispose(); }
}));
