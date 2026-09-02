import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import test from "node:test";

const root = resolve(import.meta.dirname, "..");
const srcRoot = join(root, "src");

async function walk(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await walk(path)));
    else if (entry.isFile()) files.push(path);
  }
  return files;
}

test("Phase G keeps OpenCode standard Task as the only delegation runtime", async () => {
  const topLevel = new Set(await readdir(srcRoot));
  for (const forbidden of ["delegation", "task", "scheduler", "persistence", "host", "runtime"]) {
    assert.equal(topLevel.has(forbidden), false, `forbidden runtime directory exists: src/${forbidden}`);
  }

  const files = await walk(srcRoot);
  const production = (await Promise.all(files.map((file) => readFile(file, "utf8")))).join("\n");

  for (const forbidden of [
    "delegate_parallel",
    "ChildSupervisor",
    "ExecutionStore",
    "ExecutionRepository",
    "InvocationContextStore",
    "AgentResult",
    "HostAdapter",
    "HostRecoveryAdapter",
  ]) {
    assert.equal(production.includes(forbidden), false, `forbidden runtime symbol exists: ${forbidden}`);
  }
});

test("Phase G does not register a custom tool surface", async () => {
  const plugin = await readFile(join(srcRoot, "opencode", "plugin.ts"), "utf8");
  assert.equal(/\btool\s*:/.test(plugin), false);
  assert.equal(plugin.includes("delegate"), false);
});
