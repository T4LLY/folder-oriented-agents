import type { Hooks } from "@opencode-ai/plugin";

import { FolderOrientedAgentsError } from "../errors.js";
import type { CompiledAgentSource, CompiledHierarchy } from "../hierarchy/types.js";

export const OPENCODE_1_18_25_BUILTIN_AGENT_IDS = Object.freeze([
  "build",
  "plan",
  "general",
  "explore",
  "compaction",
  "title",
  "summary",
] as const);

const BUILTIN_AGENT_IDS = new Set<string>(OPENCODE_1_18_25_BUILTIN_AGENT_IDS);

type ConfigHookInput = Parameters<NonNullable<Hooks["config"]>>[0];
type ConfigAgentMap = NonNullable<ConfigHookInput["agent"]>;
type ConfigAgent = Exclude<ConfigAgentMap[string], undefined>;

// @opencode-ai/sdk 1.18.25 does not expose core `subagent_depth` yet even
// though OpenCode v1.18.25 reads it at runtime. Keep that drift isolated here.
type ConfigWithSubagentDepth = ConfigHookInput & {
  subagent_depth?: number;
};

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

export interface OpenCodeConfigPlan {
  readonly agent: Record<string, HookSafeAgentConfig | ConfigAgent | undefined>;
  readonly subagentDepth: number;
}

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

export function compileOpenCodeAgent(source: CompiledAgentSource): HookSafeAgentConfig {
  const settings = cloneValue(source.settings) as Record<string, unknown>;
  const permission = compilePermission(settings.permission, source.childIds);
  delete settings.permission;

  return {
    ...settings,
    mode: (settings.mode as HookSafeAgentConfig["mode"] | undefined) ??
      (source.parentId === undefined ? "primary" : "subagent"),
    prompt: source.prompt,
    ...(source.parentId === undefined ? {} : { description: source.description }),
    permission,
  };
}

function findCollisions(config: ConfigHookInput, hierarchy: CompiledHierarchy): string[] {
  const existing = new Set(Object.keys(config.agent ?? {}));
  const collisions = new Set<string>();

  for (const id of hierarchy.agents.keys()) {
    if (BUILTIN_AGENT_IDS.has(id) || existing.has(id)) collisions.add(id);
  }

  return [...collisions].sort();
}

export function planOpenCodeConfig(config: ConfigHookInput, hierarchy: CompiledHierarchy): OpenCodeConfigPlan {
  const collisions = findCollisions(config, hierarchy);
  if (collisions.length > 0) {
    fail(`FOA Agent collision: ${collisions.join(", ")}`);
  }

  const nextAgents: Record<string, HookSafeAgentConfig | ConfigAgent | undefined> = {
    ...(config.agent ?? {}),
  };

  for (const source of hierarchy.ordered) {
    nextAgents[source.id] = compileOpenCodeAgent(source);
  }

  const currentDepth = (config as ConfigWithSubagentDepth).subagent_depth ?? 1;
  const subagentDepth = Math.max(currentDepth, hierarchy.maxDepth);

  return Object.freeze({
    agent: nextAgents,
    subagentDepth,
  });
}

export function installOpenCodeConfig(config: ConfigHookInput, hierarchy: CompiledHierarchy): void {
  const plan = planOpenCodeConfig(config, hierarchy);
  const mutable = config as ConfigWithSubagentDepth;

  // Validation and all derived data are complete before either mutation occurs.
  // The SDK's generated AgentConfig permission type lags the v1.18.25 core
  // permission schema, so the cast stays at this public hook boundary only.
  mutable.agent = plan.agent as ConfigAgentMap;
  mutable.subagent_depth = plan.subagentDepth;
}
