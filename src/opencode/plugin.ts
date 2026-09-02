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
    // Logging is best-effort. A log transport failure must not activate or crash FOA.
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

const FolderOrientedAgentsPlugin: Plugin = async (input, rawOptions) => {
  let active = false;

  try {
    const options = parsePluginOptions(rawOptions);
    const paths = await getPresetPaths(input.client, options.preset);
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

    await logOpenCode(input.client, "debug", "Phase H resource preflight ready", {
      preset: options.preset,
      presetRoot: paths.presetRoot,
      parallelConfigured: options.parallel !== undefined,
      agentCount: compiledHierarchy.agents.size,
      maxDepth: compiledHierarchy.maxDepth,
    });

    return {
      config: async (config) => {
        active = false;
        try {
          installOpenCodeConfig(config, compiledHierarchy);
          active = true;
          await logOpenCode(input.client, "info", "FOA activation completed", {
            preset: options.preset,
            agentCount: compiledHierarchy.agents.size,
            maxDepth: compiledHierarchy.maxDepth,
          });
        } catch (error) {
          active = false;
          await logOpenCode(input.client, "error", "FOA config preflight failed; plugin remains inactive", {
            error: errorMessage(error),
          });
        }
      },
      ...resourceHooks,
    };
  } catch (error) {
    active = false;
    await logOpenCode(input.client, "error", "FOA startup preflight failed; plugin remains inactive", {
      error: errorMessage(error),
    });
  }

  return {};
};

export default FolderOrientedAgentsPlugin;
