import type {
  AgentPermissionAction,
  AgentPermissionRuleGroup,
  AgentPermissionRulesByAgent,
  AgentPermissionRulesProvider,
  OpenCodeServerBindings,
} from "@t4lly/opencode-version-adapter";

import { FolderOrientedAgentsError } from "../errors.js";
import type { AgentPlan } from "../hierarchy/agent-plan.js";
import { createV2AgentRegistration, planV2AgentRegistration } from "./v2-agent.js";

function fail(message: string): never {
  throw new FolderOrientedAgentsError(message);
}

function permissionGroup(
  permission: string,
  rules: readonly { readonly pattern: string; readonly action: AgentPermissionAction }[],
): AgentPermissionRuleGroup {
  return Object.freeze({ permission, rules: Object.freeze(rules.map((rule) => Object.freeze({ ...rule }))) });
}

/** Preserve source rule order; namespace renaming belongs only to this V2 boundary. */
function renderSourcePermissions(input: unknown, agentID: string): AgentPermissionRuleGroup[] {
  if (input === undefined) return [];
  if (typeof input === "string") {
    return [permissionGroup("*", [{ pattern: "*", action: input as AgentPermissionAction }])];
  }
  if (input === null || typeof input !== "object" || Array.isArray(input)) {
    fail(`V2 Agent ${agentID} has invalid permission settings`);
  }

  const groups: AgentPermissionRuleGroup[] = [];
  const seen = new Set<string>();
  for (const [name, value] of Object.entries(input)) {
    if (name === "task" || name === "subagent") {
      fail(`V2 Agent ${agentID} cannot override topology delegation: ${name}`);
    }
    const namespace = name === "bash" ? "shell" : name;
    if (seen.has(namespace)) fail(`V2 Agent ${agentID} has conflicting permission namespace: ${namespace}`);
    seen.add(namespace);

    if (typeof value === "string") {
      groups.push(permissionGroup(namespace, [{ pattern: "*", action: value as AgentPermissionAction }]));
    } else if (value !== null && typeof value === "object" && !Array.isArray(value)) {
      groups.push(permissionGroup(namespace, Object.entries(value).map(([pattern, action]) => ({
        pattern,
        action: action as AgentPermissionAction,
      }))));
    } else {
      fail(`V2 Agent ${agentID} has invalid permission.${name}`);
    }
  }
  return groups;
}

/** Topology authority is last, overriding wildcard permission rules and host defaults. */
export function renderV2AgentPermissions(plan: AgentPlan): readonly AgentPermissionRuleGroup[] {
  const groups = renderSourcePermissions(plan.settings.permission, plan.id);
  groups.push(permissionGroup("subagent", [
    { pattern: "*", action: "deny" },
    ...plan.directChildIds.map((id) => ({ pattern: id, action: "allow" as const })),
  ]));
  return Object.freeze(groups);
}

/** Build and validate the entire ordered permission map before any host mutation. */
export function planV2AgentPermissions(plans: readonly AgentPlan[]): AgentPermissionRulesByAgent {
  const ids = new Set<string>();
  const entries: [string, readonly AgentPermissionRuleGroup[]][] = [];
  for (const plan of plans) {
    if (ids.has(plan.id)) fail(`Duplicate FOA Agent ID: ${plan.id}`);
    ids.add(plan.id);
    entries.push([plan.id, renderV2AgentPermissions(plan)]);
  }
  for (const plan of plans) {
    for (const child of plan.directChildIds) {
      if (!ids.has(child)) fail(`V2 Agent ${plan.id} has missing direct child: ${child}`);
    }
  }
  return Object.freeze(Object.fromEntries(entries) as Record<string, readonly AgentPermissionRuleGroup[]>);
}

/** Prepare both OVA bindings together; neither installs a transform during planning. */
export function planV2AgentBindings(
  plans: readonly AgentPlan[],
): Pick<OpenCodeServerBindings, "agentRegistration" | "agentPermissionRules"> {
  // Validate registration and authorization before returning either capability.
  planV2AgentRegistration(plans);
  const permissions = planV2AgentPermissions(plans);
  const agentRegistration = createV2AgentRegistration(plans);
  const agentPermissionRules: AgentPermissionRulesProvider = () => permissions;
  return Object.freeze({ agentRegistration, agentPermissionRules });
}
