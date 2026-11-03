import type { AgentPlan } from "../hierarchy/agent-plan.js";
import { FolderOrientedAgentsError } from "../errors.js";
import { planV2AgentRegistration } from "./v2-agent.js";
import { planV2AgentPermissions } from "./v2-permission.js";

type Data = Record<string, unknown>;

function record(value: unknown): Data | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Data
    : undefined;
}

function fail(message: string): never {
  throw new FolderOrientedAgentsError(`V2 Agent activation audit: ${message}`);
}

function equal(actual: unknown, expected: unknown): boolean {
  if (actual === expected) return true;
  if (actual === null || expected === null || typeof actual !== "object" || typeof expected !== "object") {
    return false;
  }
  if (Array.isArray(actual) || Array.isArray(expected)) {
    return Array.isArray(actual) && Array.isArray(expected) &&
      actual.length === expected.length && actual.every((item, index) => equal(item, expected[index]));
  }
  const a = record(actual);
  const b = record(expected);
  if (a === undefined || b === undefined) return false;
  const keys = Object.keys(b);
  return Object.keys(a).length === keys.length && keys.every((key) => Object.hasOwn(a, key) && equal(a[key], b[key]));
}

function hasWildcard(value: string): boolean {
  return /[?*]/.test(value);
}

function globPattern(glob: string): RegExp {
  const source = [...glob].map((character) =>
    character === "*" ? ".*" : character === "?" ? "." : character.replace(/[\\^$.|+()[\]{}]/g, "\\$&")).join("");
  return new RegExp(`^${source}$`, "s");
}

/**
 * Validate the immediately visible V2 state before FOA's limiter is activated.
 * This detects partial/corrupted registration but cannot guarantee that a later
 * independent host transform will not overwrite the namespace on replay.
 */
export async function auditV2Activation(context: unknown, plans: readonly AgentPlan[]): Promise<void> {
  const host = record(context);
  const domain = record(host?.agent);
  if (typeof domain?.list !== "function") fail("agent.list is unavailable");
  const result = record(await domain.list());
  if (!Array.isArray(result?.data)) fail("agent.list returned an invalid envelope");

  const agents = new Map<string, Data>();
  for (const item of result.data) {
    const agent = record(item);
    if (typeof agent?.id !== "string" || agents.has(agent.id)) fail("invalid or duplicate host Agent ID");
    agents.set(agent.id, agent);
  }

  const definitions = planV2AgentRegistration(plans);
  const permissions = planV2AgentPermissions(plans);
  for (const plan of plans) {
    const agent = agents.get(plan.id);
    if (!agent) fail(`missing ${plan.id}`);
    const definition = definitions[plan.id];
    if (!definition) fail(`missing definition for ${plan.id}`);
    if (agent.mode !== definition.mode || agent.system !== definition.prompt) {
      fail(`changed mode or prompt for ${plan.id}`);
    }
    for (const key of ["description", "hidden", "color", "steps"] as const) {
      if (definition[key] !== undefined && !equal(agent[key], definition[key])) {
        fail(`changed ${key} for ${plan.id}`);
      }
    }
    if (definition.model !== undefined) {
      const selected = record(agent.model);
      const slash = definition.model.model.indexOf("/");
      if (selected?.providerID !== definition.model.model.slice(0, slash) ||
          selected.id !== definition.model.model.slice(slash + 1) ||
          (definition.model.variant !== undefined && selected.variant !== definition.model.variant)) {
        fail(`changed model for ${plan.id}`);
      }
    }
    const settings = record(record(agent.request)?.settings);
    if ((definition.options !== undefined || definition.temperature !== undefined || definition.topP !== undefined) && !settings) {
      fail(`missing request settings for ${plan.id}`);
    }
    for (const [key, value] of Object.entries({
      ...definition.options,
      ...(definition.temperature === undefined ? {} : { temperature: definition.temperature }),
      ...(definition.topP === undefined ? {} : { topP: definition.topP }),
    })) {
      if (!equal(settings?.[key], value)) fail(`changed request setting ${key} for ${plan.id}`);
    }

    const expected = permissions[plan.id]?.flatMap((group) =>
      group.rules.map((rule) => ({ action: group.permission, resource: rule.pattern, effect: rule.action }))) ?? [];
    const namespaces = new Set(expected.map((rule) => rule.action));
    const wildcardNamespaces = [...namespaces].filter(hasWildcard).map(globPattern);
    // Only rules for these actions (or wildcard actions) can change FOA's policy.
    // Later host transforms may append unrelated read/edit/etc. rules without
    // changing the last-match decisions for FOA's own permission namespaces.
    // A FOA wildcard namespace (for example "*") covers concrete actions, so a
    // later concrete host rule matched by it does override FOA's decision.
    const relevant = Array.isArray(agent.permissions)
      ? agent.permissions.filter((value) => {
        const rule = record(value);
        const action = rule?.action;
        return typeof action !== "string" || namespaces.has(action) || hasWildcard(action) ||
          wildcardNamespaces.some((pattern) => pattern.test(action));
      })
      : [];
    const tail = relevant.slice(-expected.length);
    const matches = Array.isArray(agent.permissions) && relevant.length >= expected.length &&
      expected.every((rule, index) => {
        const observed = record(tail[index]);
        return observed?.action === rule.action && observed.resource === rule.resource && observed.effect === rule.effect;
      });
    if (!matches) {
      // Keep the rejected host rule sequence visible; do not silently relax
      // topology checks or treat a later wildcard grant as harmless.
      const observed = relevant.slice(-Math.max(expected.length, 8));
      fail(`changed or missing permission suffix for ${plan.id}: ` +
        `expected=${JSON.stringify(expected)} observed=${JSON.stringify(observed).slice(0, 2000)}`);
    }
  }
}
