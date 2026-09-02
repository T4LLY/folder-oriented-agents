import { FolderOrientedAgentsError } from "../errors.js";
import type { AgentSource, CompiledAgentSource, CompiledHierarchy, Hierarchy } from "./types.js";

function fail(message: string): never {
  throw new FolderOrientedAgentsError(message);
}

export function canonicalizeMarkdown(text: string): string {
  const withoutBom = text.startsWith("\uFEFF") ? text.slice(1) : text;
  return withoutBom.replace(/\r\n?/g, "\n").trim();
}

function compileAgent(source: AgentSource, hierarchy: Hierarchy): CompiledAgentSource {
  const fragments = [canonicalizeMarkdown(source.agentPrompt)];

  for (const childId of source.childIds) {
    const child = hierarchy.agents.get(childId);
    if (child === undefined) fail(`Hierarchy child ${childId} is missing while compiling prompt for ${source.id}`);
    if (child.parentId !== source.id) {
      fail(`Hierarchy child ${childId} does not belong to ${source.id} while compiling prompts`);
    }
    if (child.parentPrompt === undefined) {
      fail(`Direct child ${childId} has no parent.md routing fragment`);
    }
    fragments.push(canonicalizeMarkdown(child.parentPrompt));
  }

  const description = source.description === undefined ? undefined : canonicalizeMarkdown(source.description);

  return Object.freeze({
    id: source.id,
    directory: source.directory,
    ...(source.parentId === undefined ? {} : { parentId: source.parentId }),
    childIds: Object.freeze([...source.childIds]),
    depth: source.depth,
    prompt: fragments.join("\n\n"),
    ...(description === undefined ? {} : { description }),
    settings: source.settings,
  });
}

export function compileHierarchyPrompts(hierarchy: Hierarchy): CompiledHierarchy {
  const agents = new Map<string, CompiledAgentSource>();
  const ordered: CompiledAgentSource[] = [];

  for (const source of hierarchy.ordered) {
    const compiled = compileAgent(source, hierarchy);
    agents.set(compiled.id, compiled);
    ordered.push(compiled);
  }

  const root = agents.get(hierarchy.root.id);
  if (root === undefined) fail("Hierarchy root was not produced by static prompt compilation");

  return Object.freeze({
    root,
    agents: agents as ReadonlyMap<string, CompiledAgentSource>,
    ordered: Object.freeze(ordered),
    maxDepth: hierarchy.maxDepth,
  });
}
