import type { CompiledAgentSource } from "../hierarchy/types.js";
import { compileAgentPlan, type AgentPlan } from "../hierarchy/agent-plan.js";
import { FolderOrientedAgentsError } from "../errors.js";

type PermissionAction = "allow" | "ask" | "deny";
type CompiledPermission = Record<string, unknown> & {
  task: Record<string, PermissionAction>;
};

export type HookSafeAgentConfig = Record<string, unknown> & {
  mode: "primary" | "subagent" | "all";
  prompt: string;
  description?: string;
  permission: CompiledPermission;
};

function fail(message: string): never {
  throw new FolderOrientedAgentsError(message);
}

function cloneValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(cloneValue);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, cloneValue(item)]));
  }
  return value;
}

function compileTaskPermission(childIds: readonly string[]): Record<string, PermissionAction> {
  return Object.fromEntries([
    ["*", "deny"],
    ...childIds.map((childId) => [childId, "allow"] as const),
  ]);
}

function compilePermission(settingsPermission: unknown, childIds: readonly string[]): CompiledPermission {
  const task = compileTaskPermission(childIds);

  if (settingsPermission === undefined) return { task };
  if (typeof settingsPermission === "string") {
    return {
      "*": settingsPermission,
      task,
    };
  }
  if (settingsPermission === null || typeof settingsPermission !== "object" || Array.isArray(settingsPermission)) {
    fail("Validated Agent permission has an invalid compiled shape");
  }

  return {
    ...(cloneValue(settingsPermission) as Record<string, unknown>),
    task,
  };
}

export function renderV1Agent(plan: AgentPlan): HookSafeAgentConfig {
  const settings = cloneValue(plan.settings) as Record<string, unknown>;
  const permission = compilePermission(settings.permission, plan.directChildIds);
  delete settings.permission;

  return {
    ...settings,
    mode: plan.mode,
    prompt: plan.prompt,
    ...(plan.parentId === undefined ? {} : { description: plan.description }),
    permission,
  };
}

/** Compatibility export: V1 callers may still compile one source directly. */
export function compileOpenCodeAgent(source: CompiledAgentSource): HookSafeAgentConfig {
  return renderV1Agent(compileAgentPlan(source));
}
