import type { Plugin, PluginInput } from "@opencode-ai/plugin";

import { parsePluginOptions } from "../config/options.js";
import { getPresetPaths } from "../config/preset.js";
import { compileHierarchyPrompts } from "../hierarchy/compiler.js";
import { loadHierarchy } from "../hierarchy/loader.js";
import { installOpenCodeConfig } from "./compile-config.js";
import { createResourceHooks } from "./resource-hooks.js";

const SERVICE_NAME = "folder-oriented-agents";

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

const FolderOrientedAgentsPlugin: Plugin = async (input, rawOptions) => {
  let active = false;
  const options = parsePluginOptions(rawOptions);
  const paths = getPresetPaths(options.preset);
  const hierarchy = await loadHierarchy(paths.orchestratorRoot);
  const compiledHierarchy = compileHierarchyPrompts(hierarchy);
  const resourceHooks =
    options.parallel === undefined
      ? {}
      : createResourceHooks({
          parallel: options.parallel,
          agentIDs: new Set(compiledHierarchy.agents.keys()),
          isActive: () => active,
          onInvariantError: (error) =>
            logOpenCode(input.client, "error", "FOA inference limiter invariant failure", {
              error: errorMessage(error),
            }),
        });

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
