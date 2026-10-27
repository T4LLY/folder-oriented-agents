import type { Hooks } from "@opencode-ai/plugin";

import { FolderOrientedAgentsError } from "../errors.js";
import { planHierarchyAgents } from "../hierarchy/agent-plan.js";
import type { CompiledHierarchy } from "../hierarchy/types.js";
import { renderV1Agent, type HookSafeAgentConfig } from "./v1-agent.js";

export { compileOpenCodeAgent } from "./v1-agent.js";
export type { HookSafeAgentConfig } from "./v1-agent.js";

export const OPENCODE_BUILTIN_AGENT_IDS = Object.freeze([
  "build",
  "plan",
  "general",
  "explore",
  "compaction",
  "title",
  "summary",
] as const);

const BUILTIN_AGENT_IDS = new Set<string>(OPENCODE_BUILTIN_AGENT_IDS);

type ConfigHookInput = Parameters<NonNullable<Hooks["config"]>>[0];
type ConfigAgentMap = NonNullable<ConfigHookInput["agent"]>;
type ConfigAgent = Exclude<ConfigAgentMap[string], undefined>;

// The public plugin hook type may lag core config fields such as `subagent_depth`
// even when OpenCode reads them at runtime. Keep that drift isolated here.
type ConfigWithSubagentDepth = ConfigHookInput & {
  subagent_depth?: number;
};

export interface OpenCodeConfigPlan {
  readonly agent: Record<string, HookSafeAgentConfig | ConfigAgent | undefined>;
  readonly subagentDepth: number;
}

function fail(message: string): never {
  throw new FolderOrientedAgentsError(message);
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

  for (const plan of planHierarchyAgents(hierarchy)) {
    nextAgents[plan.id] = renderV1Agent(plan);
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
  // The public AgentConfig permission type may lag the core permission schema,
  // so the cast stays at this public hook boundary only.
  mutable.agent = plan.agent as ConfigAgentMap;
  mutable.subagent_depth = plan.subagentDepth;
}
