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
