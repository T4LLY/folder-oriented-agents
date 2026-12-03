import assert from "node:assert/strict";
import test from "node:test";

import { parseAgentSettings } from "../dist/config/settings.js";
import { auditV2Activation } from "../dist/opencode/v2-activation-audit.js";
import { planV2AgentPermissions } from "../dist/opencode/v2-permission.js";

async function audit(source, actions) {
  const plan = { id: "orchestrator", mode: "primary", prompt: "root", directChildIds: [], settings: parseAgentSettings(source) };
  const permissions = planV2AgentPermissions([plan]).orchestrator.flatMap(group =>
    group.rules.map(rule => ({ action: group.permission, resource: rule.pattern, effect: rule.action })));
  permissions.push(...actions.map(action => ({ action, resource: "*", effect: "allow" })));
  await auditV2Activation({ agent: { list: async () => ({ data: [{ id: plan.id, mode: plan.mode, system: plan.prompt, permissions }] }) } }, [plan]);
}

test("audit accepts disjoint literal and wildcard actions", async () => {
  await audit({}, ["read", "read*", "?dit", "shell*"]);
  await audit({ permission: { "read*": "deny" } }, ["edit*", "write?", "other"]);
  await audit({ permission: { "a*b": "deny" } }, ["a*c"]);
});

test("audit rejects overlapping action patterns, including optional suffixes and case variants", async () => {
  for (const action of ["*", "sub*", "sub?gent", "*agent", "SUBAGENT", "subagent *"]) {
    await assert.rejects(audit({}, [action]), /changed or missing permission suffix/, action);
  }
  for (const [source, action] of [["read*", "read"], ["read*", "*file"], ["a*b", "a?b"], ["a*", "*b"], ["read", "read *"], ["foo/bar", "foo\\bar"], ["*", "read*"]]) {
    await assert.rejects(audit({ permission: { [source]: "deny" } }, [action]), /changed or missing permission suffix/, `${source} / ${action}`);
  }
});
