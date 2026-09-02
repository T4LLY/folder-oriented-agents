import type { Dirent } from "node:fs";
import { lstat, readFile, readdir } from "node:fs/promises";
import { basename, join, resolve } from "node:path";

import { parseAgentSettings } from "../config/settings.js";
import { FolderOrientedAgentsError } from "../errors.js";
import { reconcileHierarchyOrder } from "./order.js";
import type { AgentSource, Hierarchy } from "./types.js";

const ROOT_AGENT_ID = "orchestrator";
const AGENT_ID_PATTERN = /^[a-z0-9_-]+$/;

interface MutableAgentSource {
  readonly id: string;
  readonly directory: string;
  readonly parentId?: string;
  readonly childIds: readonly string[];
  readonly depth: number;
  readonly agentPrompt: string;
  readonly description?: string;
  readonly parentPrompt?: string;
  readonly settings: AgentSource["settings"];
}

function fail(message: string, cause?: unknown): never {
  throw new FolderOrientedAgentsError(message, cause === undefined ? undefined : { cause });
}

async function requireOrdinaryDirectory(path: string, label: string): Promise<void> {
  let stats;
  try {
    stats = await lstat(path);
  } catch (cause) {
    fail(`${label} does not exist: ${path}`, cause);
  }
  if (stats.isSymbolicLink()) fail(`${label} must not be a symlink or junction: ${path}`);
  if (!stats.isDirectory()) fail(`${label} is not an ordinary directory: ${path}`);
}

async function readRequiredFile(directory: string, filename: string): Promise<string> {
  const path = join(directory, filename);
  let stats;
  try {
    stats = await lstat(path);
  } catch (cause) {
    fail(`Required Agent file is missing: ${path}`, cause);
  }
  if (stats.isSymbolicLink()) fail(`Required Agent file must not be a symlink: ${path}`);
  if (!stats.isFile()) fail(`Required Agent path is not a regular file: ${path}`);

  try {
    return await readFile(path, "utf8");
  } catch (cause) {
    fail(`Required Agent file could not be read: ${path}`, cause);
  }
}

function requireNonEmptyMarkdown(text: string, path: string): string {
  if (text.trim().length === 0) fail(`Required Markdown file is empty: ${path}`);
  return text;
}

function parseSettingsJson(text: string, path: string): AgentSource["settings"] {
  let value: unknown;
  try {
    value = JSON.parse(text) as unknown;
  } catch (cause) {
    fail(`Invalid JSON in Agent settings: ${path}`, cause);
  }

  try {
    return parseAgentSettings(value);
  } catch (cause) {
    if (cause instanceof FolderOrientedAgentsError) {
      fail(`${cause.message} (${path})`, cause);
    }
    throw cause;
  }
}

function validateAgentId(id: string, directory: string, isRoot: boolean): void {
  if (isRoot) {
    if (id !== ROOT_AGENT_ID) fail(`Root Agent ID must be ${ROOT_AGENT_ID}: ${directory}`);
    return;
  }
  if (!AGENT_ID_PATTERN.test(id)) fail(`Invalid Agent ID ${JSON.stringify(id)} at ${directory}`);
  if (id === ROOT_AGENT_ID) fail(`Agent ID ${ROOT_AGENT_ID} is reserved for the root Agent`);
}

function sortDirectoryEntries(entries: readonly Dirent[]): readonly Dirent[] {
  return [...entries].sort((left, right) => (left.name < right.name ? -1 : left.name > right.name ? 1 : 0));
}

function freezeSource(source: MutableAgentSource): AgentSource {
  return Object.freeze({
    ...source,
    childIds: Object.freeze([...source.childIds]),
  });
}

export async function loadHierarchy(orchestratorRoot: string): Promise<Hierarchy> {
  await requireOrdinaryDirectory(orchestratorRoot, "Root Agent directory");

  if (basename(resolve(orchestratorRoot)) !== ROOT_AGENT_ID) {
    fail(`Root Agent directory must be named ${ROOT_AGENT_ID}: ${orchestratorRoot}`);
  }

  const agents = new Map<string, AgentSource>();
  const ordered: AgentSource[] = [];
  const seenIds = new Set<string>();
  let maxDepth = 0;

  const visit = async (
    directory: string,
    id: string,
    parentId: string | undefined,
    depth: number,
  ): Promise<void> => {
    validateAgentId(id, directory, parentId === undefined);
    if (seenIds.has(id)) fail(`Duplicate Agent ID in selected preset: ${id}`);
    seenIds.add(id);

    await requireOrdinaryDirectory(directory, `Agent directory ${id}`);

    const agentPath = join(directory, "agent.md");
    const settingsPath = join(directory, "settings.json");
    const agentPrompt = requireNonEmptyMarkdown(await readRequiredFile(directory, "agent.md"), agentPath);
    const settings = parseSettingsJson(await readRequiredFile(directory, "settings.json"), settingsPath);

    let description: string | undefined;
    let parentPrompt: string | undefined;
    if (parentId !== undefined) {
      const descriptionPath = join(directory, "description.md");
      const parentPath = join(directory, "parent.md");
      description = requireNonEmptyMarkdown(await readRequiredFile(directory, "description.md"), descriptionPath);
      parentPrompt = requireNonEmptyMarkdown(await readRequiredFile(directory, "parent.md"), parentPath);
    }

    const entries = sortDirectoryEntries(await readdir(directory, { withFileTypes: true }));
    const childEntries: Dirent[] = [];
    for (const entry of entries) {
      const entryPath = join(directory, entry.name);
      if (entry.isSymbolicLink()) fail(`Symlink/junction entry is not allowed in Agent tree: ${entryPath}`);
      if (entry.isDirectory()) childEntries.push(entry);
    }

    const source = freezeSource({
      id,
      directory: resolve(directory),
      ...(parentId === undefined ? {} : { parentId }),
      childIds: childEntries.map((entry) => entry.name),
      depth,
      agentPrompt,
      ...(description === undefined ? {} : { description }),
      ...(parentPrompt === undefined ? {} : { parentPrompt }),
      settings,
    });

    agents.set(id, source);
    ordered.push(source);
    maxDepth = Math.max(maxDepth, depth);

    for (const child of childEntries) {
      await visit(join(directory, child.name), child.name, id, depth + 1);
    }
  };

  await visit(orchestratorRoot, ROOT_AGENT_ID, undefined, 0);
  const root = agents.get(ROOT_AGENT_ID);
  if (root === undefined) fail("Hierarchy root was not produced");

  const hierarchy = Object.freeze({
    root,
    agents: agents as ReadonlyMap<string, AgentSource>,
    ordered: Object.freeze([...ordered]),
    maxDepth,
  });

  return reconcileHierarchyOrder(hierarchy);
}
