import { join, relative, resolve, sep } from "node:path";

import type { PluginInput } from "@opencode-ai/plugin";

import { FolderOrientedAgentsError } from "../errors.js";

const FOA_DIRECTORY = "folder-oriented-agents";
const PRESETS_DIRECTORY = "presets";
const ROOT_AGENT_DIRECTORY = "orchestrator";

export interface PresetPaths {
  readonly openCodeConfig: string;
  readonly foaConfigRoot: string;
  readonly presetsRoot: string;
  readonly presetRoot: string;
  readonly orchestratorRoot: string;
}

function assertContained(parent: string, child: string): void {
  const pathFromParent = relative(parent, child);
  if (pathFromParent === ".." || pathFromParent.startsWith(`..${sep}`)) {
    throw new FolderOrientedAgentsError("selected preset escapes the FOA presets root");
  }
}

export function resolvePresetPaths(openCodeConfig: string, preset: string): PresetPaths {
  if (typeof openCodeConfig !== "string" || openCodeConfig.length === 0) {
    throw new FolderOrientedAgentsError("OpenCode path API returned an invalid config path");
  }

  const resolvedOpenCodeConfig = resolve(openCodeConfig);
  const foaConfigRoot = join(resolvedOpenCodeConfig, FOA_DIRECTORY);
  const presetsRoot = join(foaConfigRoot, PRESETS_DIRECTORY);
  const presetRoot = join(presetsRoot, preset);
  assertContained(resolve(presetsRoot), resolve(presetRoot));

  return Object.freeze({
    openCodeConfig,
    foaConfigRoot,
    presetsRoot,
    presetRoot,
    orchestratorRoot: join(presetRoot, ROOT_AGENT_DIRECTORY),
  });
}

export async function getPresetPaths(
  client: PluginInput["client"],
  preset: string,
): Promise<PresetPaths> {
  const openCodePathResponse = await client.path.get({
    throwOnError: true,
  });
  const openCodePath = openCodePathResponse.data;

  if (typeof openCodePath.config !== "string" || openCodePath.config.length === 0) {
    throw new FolderOrientedAgentsError("OpenCode path API did not return a usable config path");
  }

  return resolvePresetPaths(openCodePath.config, preset);
}
