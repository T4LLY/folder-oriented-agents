import { homedir } from "node:os";
import { join, relative, resolve, sep } from "node:path";

import { FolderOrientedAgentsError } from "../errors.js";

const FOA_DIRECTORY = "folder-oriented-agents";
const OPENCODE_DIRECTORY = "opencode";
const PRESETS_DIRECTORY = "presets";
const ROOT_AGENT_DIRECTORY = "orchestrator";

type Environment = Readonly<Record<string, string | undefined>>;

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

/**
 * Mirrors OpenCode's synchronous Global.Path.config rule without calling its
 * instance-scoped SDK during plugin startup. Calling the instance path SDK here can
 * re-enter the same Instance while it is still loading and deadlock startup.
 */
export function resolveOpenCodeConfigPath(
  environment: Environment = process.env,
  homeDirectory: string = homedir(),
): string {
  const configHome = environment.XDG_CONFIG_HOME || (homeDirectory ? join(homeDirectory, ".config") : undefined);
  if (!configHome) {
    throw new FolderOrientedAgentsError("OpenCode global config path cannot be resolved");
  }
  return join(configHome, OPENCODE_DIRECTORY);
}

export function resolvePresetPaths(openCodeConfig: string, preset: string): PresetPaths {
  if (typeof openCodeConfig !== "string" || openCodeConfig.length === 0) {
    throw new FolderOrientedAgentsError("OpenCode config path is invalid");
  }

  const resolvedOpenCodeConfig = resolve(openCodeConfig);
  const foaConfigRoot = join(resolvedOpenCodeConfig, FOA_DIRECTORY);
  const presetsRoot = join(foaConfigRoot, PRESETS_DIRECTORY);
  const presetRoot = join(presetsRoot, preset);
  assertContained(resolve(presetsRoot), resolve(presetRoot));

  return Object.freeze({
    openCodeConfig: resolvedOpenCodeConfig,
    foaConfigRoot,
    presetsRoot,
    presetRoot,
    orchestratorRoot: join(presetRoot, ROOT_AGENT_DIRECTORY),
  });
}

export function getPresetPaths(
  preset: string,
  environment: Environment = process.env,
  homeDirectory: string = homedir(),
): PresetPaths {
  return resolvePresetPaths(resolveOpenCodeConfigPath(environment, homeDirectory), preset);
}
