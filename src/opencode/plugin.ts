import type { Hooks, Plugin, PluginInput } from "@opencode-ai/plugin";
import {
  CAPABILITIES,
  createOpenCodeServerPlugin,
  type OpenCodeServerBindings,
} from "@t4lly/opencode-version-adapter";

import { parsePluginOptions } from "../config/options.js";
import { getPresetPaths } from "../config/preset.js";
import { compileHierarchyPrompts } from "../hierarchy/compiler.js";
import { loadHierarchy } from "../hierarchy/loader.js";
import { installOpenCodeConfig } from "./compile-config.js";
import { createResourceBindings } from "./resource-hooks.js";

const SERVICE_NAME = "folder-oriented-agents";

const RESOURCE_CAPABILITIES = Object.freeze([
  CAPABILITIES.serverLifecycle,
  CAPABILITIES.hostEventDelivery,
  CAPABILITIES.modelRequestGate,
  CAPABILITIES.toolBeforeExecution,
] as const);

type ResourceHooks = Pick<Required<Hooks>, "chat.params" | "tool.execute.before" | "event" | "dispose">;

async function logOpenCode(
  client: PluginInput["client"],
  level: "debug" | "info" | "warn" | "error",
  message: string,
  extra?: Record<string, unknown>,
): Promise<void> {
  try {
    await client.app.log({
      body: {
        service: SERVICE_NAME,
        level,
        message,
        ...(extra === undefined ? {} : { extra }),
      },
    });
  } catch {
    // Runtime-only logging is best-effort. Startup must not call back into the instance SDK.
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function createV1ResourceHooks(
  input: PluginInput,
  rawOptions: unknown,
  bindings: OpenCodeServerBindings,
): Promise<ResourceHooks> {
  const adapter = createOpenCodeServerPlugin({
    id: SERVICE_NAME,
    requiredCapabilities: RESOURCE_CAPABILITIES,
    bindings,
  });

  // OpenCode v2 is intentionally not exported yet. FOA's config activation still
  // uses the v1 config hook because the shared adapter cannot currently preserve
  // every FOA config semantic (notably standalone variant plus subagent_depth).
  const hooks = (await adapter.server(input, rawOptions)) as ResourceHooks;
  return {
    "chat.params": hooks["chat.params"],
    "tool.execute.before": hooks["tool.execute.before"],
    event: hooks.event,
    dispose: hooks.dispose,
  };
}

const FolderOrientedAgentsPlugin: Plugin = async (input, rawOptions) => {
  let active = false;
  const options = parsePluginOptions(rawOptions);
  const paths = getPresetPaths(options.preset);
  const hierarchy = await loadHierarchy(paths.orchestratorRoot);
  const compiledHierarchy = compileHierarchyPrompts(hierarchy);
  const resourceHooks =
    options.parallel === undefined
      ? {}
      : await createV1ResourceHooks(
          input,
          rawOptions,
          createResourceBindings({
            parallel: options.parallel,
            agentIDs: new Set(compiledHierarchy.agents.keys()),
            isActive: () => active,
            // TODO(adapter): consumer logging is still a v1 PluginInput SDK call;
            // the shared adapter does not expose a generation-independent log sink.
            onInvariantError: (error) =>
              logOpenCode(input.client, "error", "FOA inference limiter invariant failure", {
                error: errorMessage(error),
              }),
          }),
        );

  return {
    config: async (config) => {
      active = false;
      installOpenCodeConfig(config, compiledHierarchy);
      active = true;
    },
    ...resourceHooks,
  };
};

export default FolderOrientedAgentsPlugin;
