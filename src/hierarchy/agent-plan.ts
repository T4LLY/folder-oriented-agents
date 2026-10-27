import type { AgentSettings } from "../config/settings.js";
import type { CompiledAgentSource, CompiledHierarchy } from "./types.js";

export interface AgentPlan {
  readonly id: string;
  readonly parentId?: string;
  readonly mode: "primary" | "subagent" | "all";
  readonly prompt: string;
  readonly description?: string;
  readonly settings: AgentSettings;
  readonly directChildIds: readonly string[];
}

/** Preserve validated source intent and topology without choosing a host permission format. */
export function compileAgentPlan(source: CompiledAgentSource): AgentPlan {
  const mode = source.settings.mode as AgentPlan["mode"] | undefined;
  return Object.freeze({
    id: source.id,
    ...(source.parentId === undefined ? {} : { parentId: source.parentId }),
    mode: mode ?? (source.parentId === undefined ? "primary" : "subagent"),
    prompt: source.prompt,
    ...(source.parentId === undefined ? {} : { description: source.description }),
    settings: source.settings,
    directChildIds: source.childIds,
  });
}

/** Retain reconciled hierarchy order for either OpenCode generation. */
export function planHierarchyAgents(hierarchy: CompiledHierarchy): readonly AgentPlan[] {
  return Object.freeze(hierarchy.ordered.map(compileAgentPlan));
}
