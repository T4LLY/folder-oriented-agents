import assert from "node:assert/strict";
import test from "node:test";

import { renderV2Agent, planV2AgentRegistration, createV2AgentRegistration } from "../dist/opencode/v2-agent.js";

function plan(id, settings = {}, parentId) {
  return Object.freeze({
    id,
    ...(parentId === undefined ? {} : { parentId }),
    mode: parentId === undefined ? "primary" : "subagent",
    prompt: `prompt for ${id}`,
    ...(parentId === undefined ? {} : { description: `${id} description` }),
    directChildIds: Object.freeze([]),
    settings: Object.freeze(settings),
  });
}

test("V2 registration retains validated Agent fields in the OVA definition contract", () => {
  const source = Object.freeze({
    model: "openai/gpt-test", variant: "high", temperature: 0.2,
    top_p: 0.8, hidden: true, color: "#112233", steps: 12,
    options: Object.freeze({ reasoningEffort: "high" }),
    permission: Object.freeze({ bash: "deny" }),
  });
  const def = renderV2Agent(plan("orchestrator", source));
  assert.deepEqual(def, {
    model: { model: "openai/gpt-test", variant: "high" }, temperature: 0.2,
    topP: 0.8, hidden: true, color: "#112233", steps: 12,
    options: { reasoningEffort: "high" }, mode: "primary",
    prompt: "prompt for orchestrator",
  });
  assert.equal("permission" in def, false, "permissions are Phase 3, never partially rendered here");
  assert.deepEqual(source.permission, { bash: "deny" });
  assert.equal(Object.isFrozen(def), true);
});

test("V2 registration retains child descriptions and explicit modes", () => {
  const child = renderV2Agent(plan("worker", {}, "orchestrator"));
  assert.equal(child.mode, "subagent");
  assert.equal(child.description, "worker description");
  const root = renderV2Agent(plan("orchestrator"));
  assert.equal("description" in root, false);
});

test("all plans are validated before OVA installs any transform", () => {
  assert.throws(
    () => createV2AgentRegistration([plan("orchestrator"), plan("worker", { variant: "high" }, "orchestrator")]),
    /variant without model/,
  );
  assert.throws(() => planV2AgentRegistration([plan("orchestrator", { model: "invalid" })]), /provider\/model/);
  assert.throws(() => planV2AgentRegistration([plan("orchestrator"), plan("orchestrator")]), /Duplicate FOA Agent ID/);
  assert.throws(() => planV2AgentRegistration([plan("explore")]), /FOA Agent collision: explore/);
});

test("registered definitions preserve hierarchy order and reject all initially visible collisions", () => {
  const register = createV2AgentRegistration([plan("orchestrator"), plan("worker", {}, "orchestrator")]);
  assert.throws(() => register({ existingAgentIDs: ["build", "worker", "orchestrator", "worker"] }), /orchestrator, worker/);
  const definitions = register({ existingAgentIDs: ["build", "general", "other"] });
  assert.deepEqual(Object.keys(definitions), ["orchestrator", "worker"]);
  assert.equal(definitions.orchestrator.mode, "primary");
  assert.equal(definitions.worker.mode, "subagent");
  assert.equal(Object.isFrozen(definitions), true);
});
