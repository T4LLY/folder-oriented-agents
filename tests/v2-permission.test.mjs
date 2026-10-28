import assert from "node:assert/strict";
import test from "node:test";

import { parseAgentSettings } from "../dist/config/settings.js";
import {
  planV2AgentBindings,
  planV2AgentPermissions,
  renderV2AgentPermissions,
} from "../dist/opencode/v2-permission.js";

function plan(id, settings = {}, directChildIds = [], parentId) {
  return Object.freeze({
    id,
    ...(parentId === undefined ? {} : { parentId }),
    mode: parentId === undefined ? "primary" : "subagent",
    prompt: `prompt for ${id}`,
    directChildIds: Object.freeze(directChildIds),
    settings: parseAgentSettings(settings),
  });
}

// Same last-matching rule semantics documented in OVA and the V2 host.
function allowed(groups, namespace, resource) {
  let effect = "deny";
  for (const group of groups) {
    if (group.permission !== namespace && group.permission !== "*") continue;
    for (const rule of group.rules) {
      if (rule.pattern === "*" || rule.pattern === resource) effect = rule.action;
    }
  }
  return effect;
}

test("V2 direct-child authorization follows the full hierarchy", () => {
  const root = plan("orchestrator", {}, ["explorer"]);
  const child = plan("explorer", {}, ["tracer"], "orchestrator");
  const leaf = plan("tracer", {}, [], "explorer");
  const mapped = planV2AgentPermissions([root, child, leaf]);
  assert.deepEqual(mapped.orchestrator, [{ permission: "subagent", rules: [
    { pattern: "*", action: "deny" }, { pattern: "explorer", action: "allow" },
  ] }]);
  assert.equal(allowed(mapped.orchestrator, "subagent", "explorer"), "allow");
  assert.equal(allowed(mapped.orchestrator, "subagent", "tracer"), "deny");
  assert.equal(allowed(mapped.orchestrator, "subagent", "other"), "deny");
  assert.equal(allowed(mapped.explorer, "subagent", "tracer"), "allow");
  assert.equal(allowed(mapped.explorer, "subagent", "orchestrator"), "deny");
  assert.equal(allowed(mapped.tracer, "subagent", "explorer"), "deny");
  assert.equal(Object.isFrozen(mapped), true);
  assert.equal(Object.isFrozen(mapped.orchestrator), true);
  assert.equal(Object.isFrozen(mapped.orchestrator[0].rules), true);
  assert.equal(Object.isFrozen(mapped.orchestrator[0].rules[0]), true);
});

test("source wildcard deny precedes topology overrides; other permissions keep their order", () => {
  const settings = {
    permission: { "*": "deny", bash: { "*": "ask", "git status": "allow" }, read: "allow" },
  };
  const before = structuredClone(settings);
  const mapped = renderV2AgentPermissions(plan("orchestrator", settings, ["explorer"]));
  assert.deepEqual(mapped, [
    { permission: "*", rules: [{ pattern: "*", action: "deny" }] },
    { permission: "shell", rules: [{ pattern: "*", action: "ask" }, { pattern: "git status", action: "allow" }] },
    { permission: "read", rules: [{ pattern: "*", action: "allow" }] },
    { permission: "subagent", rules: [{ pattern: "*", action: "deny" }, { pattern: "explorer", action: "allow" }] },
  ]);
  assert.equal(allowed(mapped, "subagent", "explorer"), "allow");
  assert.equal(allowed(mapped, "subagent", "tracer"), "deny");
  assert.equal(allowed(mapped, "shell", "git status"), "allow");
  assert.equal(allowed(mapped, "shell", "rm -rf /"), "ask");
  assert.deepEqual(settings, before);
});

test("action-form permission becomes wildcard rule while direct-child authorization remains overriding", () => {
  const root = renderV2AgentPermissions(plan("orchestrator", { permission: "deny" }, ["worker"]));
  assert.deepEqual(root, [
    { permission: "*", rules: [{ pattern: "*", action: "deny" }] },
    { permission: "subagent", rules: [{ pattern: "*", action: "deny" }, { pattern: "worker", action: "allow" }] },
  ]);
  assert.equal(allowed(root, "subagent", "worker"), "allow");
  assert.equal(allowed(root, "subagent", "unknown"), "deny");
  assert.equal(allowed(root, "read", "any"), "deny");
});

test("conflicting V2 namespace aliases fail rather than silently overwriting", () => {
  assert.throws(() => renderV2AgentPermissions(plan("orchestrator", {
    permission: { bash: "deny", shell: "allow" },
  })), /conflicting permission namespace: shell/);
  for (const key of ["task", "subagent"]) {
    assert.throws(() => parseAgentSettings({ permission: { [key]: "allow" } }), new RegExp(`permission\\.${key}`));
    assert.throws(() => parseAgentSettings({ permission: { [key]: { "*": "deny" } } }), new RegExp(`permission\\.${key}`));
  }
});

test("invalid hierarchy or registration settings abort complete binding preflight", () => {
  assert.throws(() => planV2AgentBindings([
    plan("orchestrator", {}, ["worker"]),
  ]), /missing direct child: worker/);
  assert.throws(() => planV2AgentBindings([
    plan("orchestrator"), plan("orchestrator"),
  ]), /Duplicate FOA Agent ID/);
  assert.throws(() => planV2AgentBindings([plan("explore")]), /FOA Agent collision/);
  assert.throws(() => planV2AgentBindings([
    plan("orchestrator", { permission: { bash: "deny", shell: "allow" } }),
  ]), /conflicting permission namespace/);
  assert.throws(() => planV2AgentBindings([
    plan("orchestrator", { variant: "high" }),
  ]), /variant without model/);
});

test("completed capability binding uses identical IDs, is stable on repeated calls and checks host collisions", () => {
  const bindings = planV2AgentBindings([
    plan("orchestrator", {}, ["worker"]),
    plan("worker", {}, [], "orchestrator"),
  ]);
  assert.deepEqual(Object.keys(bindings.agentRegistration({ existingAgentIDs: [] })), ["orchestrator", "worker"]);
  assert.deepEqual(Object.keys(bindings.agentPermissionRules()), ["orchestrator", "worker"]);
  assert.strictEqual(bindings.agentPermissionRules(), bindings.agentPermissionRules());
  assert.throws(() => bindings.agentRegistration({ existingAgentIDs: ["worker"] }), /FOA Agent collision: worker/);
  assert.equal("setup" in bindings, false, "Phase 3 does not activate V2");
});
