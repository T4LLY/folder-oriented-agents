import type { PresetPaths } from "../config/preset.js";
import { loadHierarchy } from "../hierarchy/loader.js";
import { compileHierarchyPrompts } from "../hierarchy/compiler.js";
import { planHierarchyAgents } from "../hierarchy/agent-plan.js";
import { planV2AgentBindings } from "./v2-permission.js";

/** The same compiler and permission planner serve startup and read-only selection. */
export async function compileV2Preset(paths: PresetPaths, writeOrderMetadata: boolean) {
  const plans = planHierarchyAgents(compileHierarchyPrompts(await loadHierarchy(paths.orchestratorRoot, writeOrderMetadata)));
  return { plans, bindings: planV2AgentBindings(plans) };
}
