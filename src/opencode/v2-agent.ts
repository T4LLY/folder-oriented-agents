import type {
  AgentDefinition,
  AgentDefinitions,
  AgentRegistration,
  AgentRegistrationContext,
} from "@t4lly/opencode-version-adapter";

import { FolderOrientedAgentsError } from "../errors.js";
import type { AgentPlan } from "../hierarchy/agent-plan.js";
import { OPENCODE_BUILTIN_AGENT_IDS } from "./compile-config.js";

const RESERVED_AGENT_IDS = new Set<string>(OPENCODE_BUILTIN_AGENT_IDS);

function fail(message: string): never {
  throw new FolderOrientedAgentsError(message);
}

/** Convert validated Agent settings to OVA's non-permission V2 Agent contract. */
export function renderV2Agent(plan: AgentPlan): AgentDefinition {
  const settings = plan.settings;
  const model = settings.model;
  const variant = settings.variant;

  if (variant !== undefined && model === undefined) {
    fail(`V2 Agent ${plan.id} specifies variant without model; no equivalent host contract is approved`);
  }
  if (model !== undefined && (typeof model !== "string" || !/^[^/#]+\/[^#]+$/.test(model))) {
    fail(`V2 Agent ${plan.id} requires a provider/model reference`);
  }

  return Object.freeze({
    ...(model === undefined ? {} : { model: { model, ...(variant === undefined ? {} : { variant: variant as string }) } }),
    ...(settings.temperature === undefined ? {} : { temperature: settings.temperature as number }),
    ...(settings.top_p === undefined ? {} : { topP: settings.top_p as number }),
    ...(settings.hidden === undefined ? {} : { hidden: settings.hidden as boolean }),
    ...(settings.color === undefined ? {} : { color: settings.color as string }),
    ...(settings.steps === undefined ? {} : { steps: settings.steps as number }),
    ...(settings.options === undefined ? {} : { options: settings.options as Readonly<Record<string, unknown>> }),
    mode: plan.mode,
    prompt: plan.prompt,
    ...(plan.description === undefined ? {} : { description: plan.description }),
  });
}

/** Resolve every definition before asking OVA to change host state. */
export function planV2AgentRegistration(plans: readonly AgentPlan[]): AgentDefinitions {
  const seen = new Set<string>();
  const definitions: [string, AgentDefinition][] = [];
  for (const plan of plans) {
    if (seen.has(plan.id)) fail(`Duplicate FOA Agent ID: ${plan.id}`);
    if (RESERVED_AGENT_IDS.has(plan.id)) fail(`FOA Agent collision: ${plan.id}`);
    seen.add(plan.id);
    definitions.push([plan.id, renderV2Agent(plan)]);
  }
  return Object.freeze(Object.fromEntries(definitions) as Record<string, AgentDefinition>);
}

/**
 * Supply OVA's Agent registration capability with a fully planned definition set.
 * This rejects all collisions visible in the initial list, but cannot detect an
 * Agent added after OVA's list() call. Keep V2 setup unexported until the host
 * provides effective collision/replay guarantees and Phase 3 installs policy.
 */
export function createV2AgentRegistration(plans: readonly AgentPlan[]): AgentRegistration {
  const definitions = planV2AgentRegistration(plans);
  const ids = new Set(Object.keys(definitions));
  return (context: AgentRegistrationContext): AgentDefinitions => {
    const collisions = [...new Set(context.existingAgentIDs.filter((id) => ids.has(id)))].sort();
    if (collisions.length > 0) fail(`FOA Agent collision: ${collisions.join(", ")}`);
    return definitions;
  };
}
