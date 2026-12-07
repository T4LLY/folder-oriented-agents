import {
  CAPABILITIES,
  createOpenCodeServerPlugin,
  type Cleanup,
} from "@t4lly/opencode-version-adapter";

import { parsePluginOptions } from "../config/options.js";
import { resolveStartupPreset } from "../config/preset-selection.js";
import { compileV2Preset } from "./preset-preflight.js";
import { registerPresetRpc } from "./preset-rpc.js";
import { createResourceBindings } from "./resource-hooks.js";
import { auditV2Activation } from "./v2-activation-audit.js";

const SERVICE_NAME = "folder-oriented-agents";

/**
 * OpenCode 2 loader entrypoint: compile the selected preset, then install
 * Agent registration, ordered permissions, and optional inference gating.
 * Host-wide transform ordering and namespace arbitration belong to OpenCode.
 */
export async function prepareV2Setup(context: unknown): Promise<Cleanup | void> {
  const rawOptions = context !== null && typeof context === "object"
    ? Reflect.get(context, "options")
    : undefined;
  const options = parsePluginOptions(rawOptions);
  const { preset, paths } = await resolveStartupPreset(options.preset);
  const { plans, bindings: agentBindings } = await compileV2Preset(paths, true);

  let active = false;
  const resources = options.parallel === undefined ? undefined : createResourceBindings({
    parallel: options.parallel,
    agentIDs: new Set(plans.map((plan) => plan.id)),
    isActive: () => active,
  });
  const module = createOpenCodeServerPlugin({
    id: SERVICE_NAME,
    requiredCapabilities: [
      CAPABILITIES.serverLifecycle,
      CAPABILITIES.agentRegistration,
      CAPABILITIES.agentPermissionRules,
      ...(resources === undefined ? [] : [
        CAPABILITIES.modelRequestGate,
        CAPABILITIES.toolBeforeExecution,
        CAPABILITIES.hostEventDelivery,
      ]),
    ],
    optionalPluginRpc: true,
    async createBindings({ pluginRpc }) {
      if (pluginRpc) await registerPresetRpc(pluginRpc, paths, preset, options.preset, () => active);
      return { ...agentBindings, ...resources };
    },
  });

  let cleanup: Cleanup | void = undefined;
  try {
    cleanup = await module.setup(context);
    await auditV2Activation(context, plans);
    active = true;
    return async () => {
      active = false;
      await cleanup?.();
    };
  } catch (error) {
    active = false;
    // Audit failures after successful setup must dispose every committed transform.
    try {
      await cleanup?.();
    } catch (rollbackError) {
      await resources?.lifecycleCleanup?.();
      throw new AggregateError([error, rollbackError], "V2 setup and rollback failed");
    }
    // Setup may fail before OVA acquires ownership of this resource.
    await resources?.lifecycleCleanup?.();
    throw error;
  }
}
