import assert from "node:assert/strict";
import test from "node:test";

import { compileAgentPlan, planHierarchyAgents } from "../dist/hierarchy/agent-plan.js";
import { compileOpenCodeAgent, planOpenCodeConfig } from "../dist/opencode/compile-config.js";
import { renderV1Agent } from "../dist/opencode/v1-agent.js";

function agent(id, settings, childIds = [], parentId) {
  return Object.freeze({
    id,
    ...(parentId === undefined ? {} : { parentId }),
    prompt: `${id} prompt`,
    ...(parentId === undefined ? {} : { description: `${id} description` }),
    childIds: Object.freeze(childIds),
    settings: Object.freeze(settings),
  });
}

function hierarchy(ordered) {
  return {
    root: ordered[0],
    ordered: Object.freeze(ordered),
    agents: new Map(ordered.map((item) => [item.id, item])),
    maxDepth: 2,
  };
}

test("generation-neutral Agent plans retain order, settings and topology without host rules", () => {
  const root = agent("orchestrator", {
    model: "openai/test",
    variant: "high",
    permission: { bash: "deny", read: { "*": "allow" } },
  }, ["worker", "helper"]);
  const worker = agent("worker", { mode: "all", permission: "deny" }, ["leaf"], "orchestrator");
  const leaf = agent("leaf", { variant: "fast" }, [], "worker");
  const helper = agent("helper", { mode: "primary" }, [], "orchestrator");
  const compiled = hierarchy([root, worker, leaf, helper]);

  const plans = planHierarchyAgents(compiled);
  assert.equal(Object.isFrozen(plans), true);
  assert.deepEqual(plans.map((item) => item.id), ["orchestrator", "worker", "leaf", "helper"]);
  assert.deepEqual(plans.map((item) => item.mode), ["primary", "all", "subagent", "primary"]);
  assert.strictEqual(plans[0].settings, root.settings);
  assert.strictEqual(plans[0].directChildIds, root.childIds);
  assert.deepEqual(plans[0].directChildIds, ["worker", "helper"]);
  assert.deepEqual(plans[1].directChildIds, ["leaf"]);
  assert.equal(Object.isFrozen(plans[0]), true);
  assert.equal(plans[0].settings.permission.task, undefined);
  assert.equal(Object.hasOwn(plans[0], "permission"), false);
  assert.equal(Object.hasOwn(plans[0], "subagentDepth"), false);
  assert.equal(Object.hasOwn(plans[0], "description"), false);
  assert.equal(plans[1].description, "worker description");
  assert.equal(plans[2].settings.variant, "fast");
  assert.deepEqual(compiled.ordered.map((item) => item.id), plans.map((item) => item.id));
});

test("V1 renderer preserves byte-for-byte field order, source settings and direct-child policy", () => {
  const root = agent("orchestrator", {
    model: "openai/test",
    variant: "high",
    temperature: 0.3,
    options: { custom: [1, { enabled: true }] },
    permission: { bash: "deny", read: { "*": "allow" } },
  }, ["worker"]);
  const worker = agent("worker", { variant: "fast", permission: "deny" }, [], "orchestrator");
  const compiled = hierarchy([root, worker]);
  const before = structuredClone(root.settings);
  const plan = compileAgentPlan(root);
  const expectedRoot = {
    model: "openai/test",
    variant: "high",
    temperature: 0.3,
    options: { custom: [1, { enabled: true }] },
    mode: "primary",
    prompt: "orchestrator prompt",
    permission: {
      bash: "deny", read: { "*": "allow" }, task: { "*": "deny", worker: "allow" },
    },
  };
  assert.equal(JSON.stringify(renderV1Agent(plan)), JSON.stringify(expectedRoot));
  assert.equal(JSON.stringify(compileOpenCodeAgent(root)), JSON.stringify(expectedRoot));
  const configPlan = planOpenCodeConfig({ agent: { user: { prompt: "existing" } }, subagent_depth: 5 }, compiled);
  assert.deepEqual(Object.keys(configPlan.agent), ["user", "orchestrator", "worker"]);
  assert.equal(Object.hasOwn(configPlan, "subagentDepth"), false);
  assert.deepEqual(configPlan.agent.worker.permission, { "*": "deny", task: { "*": "deny" } });
  assert.equal(configPlan.agent.worker.variant, "fast");
  assert.deepEqual(root.settings, before);
  assert.equal(Object.hasOwn(root.settings.permission, "task"), false);
});
