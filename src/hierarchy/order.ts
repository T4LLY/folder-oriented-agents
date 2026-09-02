import { randomUUID } from "node:crypto";
import { lstat, open, readFile, rename, rm } from "node:fs/promises";
import type { FileHandle } from "node:fs/promises";
import { join } from "node:path";

import { FolderOrientedAgentsError } from "../errors.js";
import type { AgentSource, Hierarchy } from "./types.js";

const AGENT_ID_PATTERN = /^[a-z0-9_-]+$/;
const ORDER_FILENAME = "order.json";

interface OrderPlan {
  readonly source: AgentSource;
  readonly orderPath: string;
  readonly nextOrder: readonly string[];
  readonly shouldWrite: boolean;
}

function fail(message: string, cause?: unknown): never {
  throw new FolderOrientedAgentsError(message, cause === undefined ? undefined : { cause });
}

function isNotFound(cause: unknown): boolean {
  return cause instanceof Error && "code" in cause && cause.code === "ENOENT";
}

function validateOrderValue(value: unknown, orderPath: string): readonly string[] {
  if (!Array.isArray(value)) fail(`${ORDER_FILENAME} must contain a JSON array: ${orderPath}`);

  const seen = new Set<string>();
  const result: string[] = [];
  for (const entry of value) {
    if (typeof entry !== "string") fail(`${ORDER_FILENAME} entries must be Agent ID strings: ${orderPath}`);
    if (!AGENT_ID_PATTERN.test(entry)) {
      fail(`${ORDER_FILENAME} contains an invalid Agent ID ${JSON.stringify(entry)}: ${orderPath}`);
    }
    if (seen.has(entry)) fail(`${ORDER_FILENAME} contains a duplicate Agent ID ${JSON.stringify(entry)}: ${orderPath}`);
    seen.add(entry);
    result.push(entry);
  }

  return Object.freeze(result);
}

async function readOrder(directory: string): Promise<readonly string[] | undefined> {
  const orderPath = join(directory, ORDER_FILENAME);
  let stats;
  try {
    stats = await lstat(orderPath);
  } catch (cause) {
    if (isNotFound(cause)) return undefined;
    fail(`${ORDER_FILENAME} metadata could not be inspected: ${orderPath}`, cause);
  }

  if (stats.isSymbolicLink()) fail(`${ORDER_FILENAME} must not be a symlink: ${orderPath}`);
  if (!stats.isFile()) fail(`${ORDER_FILENAME} must be a regular file: ${orderPath}`);

  let text: string;
  try {
    text = await readFile(orderPath, "utf8");
  } catch (cause) {
    fail(`${ORDER_FILENAME} could not be read: ${orderPath}`, cause);
  }

  let value: unknown;
  try {
    value = JSON.parse(text) as unknown;
  } catch (cause) {
    fail(`Invalid JSON in ${ORDER_FILENAME}: ${orderPath}`, cause);
  }

  return validateOrderValue(value, orderPath);
}

function reconcileOrder(existing: readonly string[] | undefined, currentChildren: readonly string[]): readonly string[] {
  const current = new Set(currentChildren);
  const retained = existing === undefined ? [] : existing.filter((id) => current.has(id));
  const retainedSet = new Set(retained);
  const added = currentChildren.filter((id) => !retainedSet.has(id)).sort();
  return Object.freeze([...retained, ...added]);
}

function sameOrder(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

async function planOrder(source: AgentSource): Promise<OrderPlan> {
  const existing = await readOrder(source.directory);
  const nextOrder = reconcileOrder(existing, source.childIds);

  return Object.freeze({
    source,
    orderPath: join(source.directory, ORDER_FILENAME),
    nextOrder,
    shouldWrite:
      existing === undefined ? source.childIds.length > 0 : !sameOrder(existing, nextOrder),
  });
}

async function writeOrderAtomically(orderPath: string, order: readonly string[]): Promise<void> {
  const temporaryPath = `${orderPath}.${process.pid}.${randomUUID()}.tmp`;
  let handle: FileHandle | undefined;

  try {
    handle = await open(temporaryPath, "wx");
    await handle.writeFile(`${JSON.stringify(order)}\n`, "utf8");
    await handle.sync();
    await handle.close();
    handle = undefined;
    await rename(temporaryPath, orderPath);
  } catch (cause) {
    if (handle !== undefined) {
      try {
        await handle.close();
      } catch {
        // Best-effort cleanup only; preserve the primary failure.
      }
    }
    try {
      await rm(temporaryPath, { force: true });
    } catch {
      // Best-effort cleanup only; preserve the primary failure.
    }
    fail(`${ORDER_FILENAME} could not be written atomically: ${orderPath}`, cause);
  }
}

function freezeSourceWithOrder(source: AgentSource, childIds: readonly string[]): AgentSource {
  return Object.freeze({
    ...source,
    childIds: Object.freeze([...childIds]),
  });
}

function rebuildHierarchy(hierarchy: Hierarchy, plans: readonly OrderPlan[]): Hierarchy {
  const agents = new Map<string, AgentSource>();
  for (const plan of plans) {
    agents.set(plan.source.id, freezeSourceWithOrder(plan.source, plan.nextOrder));
  }

  const root = agents.get(hierarchy.root.id);
  if (root === undefined) fail("Hierarchy root was lost while applying child order");

  const ordered: AgentSource[] = [];
  const visit = (source: AgentSource): void => {
    ordered.push(source);
    for (const childId of source.childIds) {
      const child = agents.get(childId);
      if (child === undefined) fail(`Hierarchy child ${childId} was lost while applying child order`);
      visit(child);
    }
  };
  visit(root);

  return Object.freeze({
    root,
    agents: agents as ReadonlyMap<string, AgentSource>,
    ordered: Object.freeze(ordered),
    maxDepth: hierarchy.maxDepth,
  });
}

export async function reconcileHierarchyOrder(hierarchy: Hierarchy): Promise<Hierarchy> {
  const plans: OrderPlan[] = [];

  // Read and validate every order file before mutating any metadata.
  for (const source of hierarchy.ordered) {
    plans.push(await planOrder(source));
  }

  for (const plan of plans) {
    if (plan.shouldWrite) await writeOrderAtomically(plan.orderPath, plan.nextOrder);
  }

  return rebuildHierarchy(hierarchy, plans);
}
