import type { AgentSettings } from "../config/settings.js";

export interface AgentSource {
  readonly id: string;
  readonly directory: string;
  readonly parentId?: string;
  readonly childIds: readonly string[];
  readonly depth: number;
  readonly agentPrompt: string;
  readonly description?: string;
  readonly parentPrompt?: string;
  readonly settings: AgentSettings;
}

export interface Hierarchy {
  readonly root: AgentSource;
  readonly agents: ReadonlyMap<string, AgentSource>;
  readonly ordered: readonly AgentSource[];
  readonly maxDepth: number;
}

export interface CompiledAgentSource {
  readonly id: string;
  readonly directory: string;
  readonly parentId?: string;
  readonly childIds: readonly string[];
  readonly depth: number;
  readonly prompt: string;
  readonly description?: string;
  readonly settings: AgentSettings;
}

export interface CompiledHierarchy {
  readonly root: CompiledAgentSource;
  readonly agents: ReadonlyMap<string, CompiledAgentSource>;
  readonly ordered: readonly CompiledAgentSource[];
  readonly maxDepth: number;
}
