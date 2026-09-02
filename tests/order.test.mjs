import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rename, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { resolvePresetPaths } from "../dist/config/preset.js";
import { loadHierarchy } from "../dist/hierarchy/loader.js";

async function createFixture() {
  const base = await mkdtemp(join(tmpdir(), "foa-phase-d-"));
  const config = join(base, "opencode-config");
  const paths = resolvePresetPaths(config, "default");
  await mkdir(paths.orchestratorRoot, { recursive: true });
  await writeFile(join(paths.orchestratorRoot, "agent.md"), "root prompt\n", "utf8");
  await writeFile(join(paths.orchestratorRoot, "settings.json"), "{}\n", "utf8");
  return { base, paths };
}

async function addChild(parentDirectory, id) {
  const directory = join(parentDirectory, id);
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, "agent.md"), `${id} prompt\n`, "utf8");
  await writeFile(join(directory, "description.md"), `${id} description\n`, "utf8");
  await writeFile(join(directory, "parent.md"), `${id} routing\n`, "utf8");
  await writeFile(join(directory, "settings.json"), "{}\n", "utf8");
  return directory;
}

async function withFixture(run) {
  const fixture = await createFixture();
  try {
    await run(fixture);
  } finally {
    await rm(fixture.base, { recursive: true, force: true });
  }
}

async function readOrder(directory) {
  return JSON.parse(await readFile(join(directory, "order.json"), "utf8"));
}

async function symlinkOrSkip(t, target, path) {
  try {
    await symlink(target, path, "file");
  } catch (error) {
    if (error && typeof error === "object" && ["EPERM", "EACCES", "ENOTSUP"].includes(error.code)) {
      t.skip(`symlink creation unavailable: ${error.code}`);
      return false;
    }
    throw error;
  }
  return true;
}

test("seeds missing order.json from lexical direct children and is byte-stable on repeat", async () => {
  await withFixture(async ({ paths }) => {
    await addChild(paths.orchestratorRoot, "c");
    await addChild(paths.orchestratorRoot, "a");

    const first = await loadHierarchy(paths.orchestratorRoot);
    const firstBytes = await readFile(join(paths.orchestratorRoot, "order.json"), "utf8");
    const second = await loadHierarchy(paths.orchestratorRoot);
    const secondBytes = await readFile(join(paths.orchestratorRoot, "order.json"), "utf8");

    assert.deepEqual(first.root.childIds, ["a", "c"]);
    assert.deepEqual(second.root.childIds, ["a", "c"]);
    assert.equal(firstBytes, '["a","c"]\n');
    assert.equal(secondBytes, firstBytes);
  });
});

test("keeps existing child positions and appends new children as a lexical batch", async () => {
  await withFixture(async ({ paths }) => {
    await addChild(paths.orchestratorRoot, "a");
    await addChild(paths.orchestratorRoot, "c");
    await loadHierarchy(paths.orchestratorRoot);

    await addChild(paths.orchestratorRoot, "d");
    await addChild(paths.orchestratorRoot, "b");
    const hierarchy = await loadHierarchy(paths.orchestratorRoot);

    assert.deepEqual(await readOrder(paths.orchestratorRoot), ["a", "c", "b", "d"]);
    assert.deepEqual(hierarchy.root.childIds, ["a", "c", "b", "d"]);
    assert.deepEqual(hierarchy.ordered.map((agent) => agent.id), ["orchestrator", "a", "c", "b", "d"]);
  });
});

test("removes stale children and treats rename as remove plus append", async () => {
  await withFixture(async ({ paths }) => {
    const a = await addChild(paths.orchestratorRoot, "a");
    await addChild(paths.orchestratorRoot, "c");
    await loadHierarchy(paths.orchestratorRoot);

    await rm(join(paths.orchestratorRoot, "c"), { recursive: true });
    await addChild(paths.orchestratorRoot, "b");
    await loadHierarchy(paths.orchestratorRoot);
    assert.deepEqual(await readOrder(paths.orchestratorRoot), ["a", "b"]);

    await rename(a, join(paths.orchestratorRoot, "d"));
    const hierarchy = await loadHierarchy(paths.orchestratorRoot);
    assert.deepEqual(await readOrder(paths.orchestratorRoot), ["b", "d"]);
    assert.deepEqual(hierarchy.root.childIds, ["b", "d"]);
  });
});

test("moving a child removes it from the old parent and appends it to the new parent", async () => {
  await withFixture(async ({ paths }) => {
    const left = await addChild(paths.orchestratorRoot, "left");
    const right = await addChild(paths.orchestratorRoot, "right");
    const worker = await addChild(left, "worker");
    await addChild(right, "z");
    await loadHierarchy(paths.orchestratorRoot);

    await rename(worker, join(right, "worker"));
    const hierarchy = await loadHierarchy(paths.orchestratorRoot);

    assert.deepEqual(await readOrder(left), []);
    assert.deepEqual(await readOrder(right), ["z", "worker"]);
    assert.deepEqual(hierarchy.agents.get("left")?.childIds, []);
    assert.deepEqual(hierarchy.agents.get("right")?.childIds, ["z", "worker"]);
  });
});

test("does not create order.json for a leaf without existing metadata", async () => {
  await withFixture(async ({ paths }) => {
    const leaf = await addChild(paths.orchestratorRoot, "leaf");
    await loadHierarchy(paths.orchestratorRoot);

    await assert.rejects(() => readFile(join(leaf, "order.json"), "utf8"), (error) => error?.code === "ENOENT");
  });
});

test("strictly rejects malformed, duplicate, non-string, and invalid Agent IDs in order.json", async () => {
  for (const content of [
    "{}\n",
    '["a","a"]\n',
    '["a",1]\n',
    '["Upper"]\n',
    "{not json",
  ]) {
    await withFixture(async ({ paths }) => {
      await addChild(paths.orchestratorRoot, "a");
      await writeFile(join(paths.orchestratorRoot, "order.json"), content, "utf8");
      await assert.rejects(() => loadHierarchy(paths.orchestratorRoot), /order\.json|Invalid JSON/);
    });
  }
});

test("rejects symlinked order.json metadata", async (t) => {
  await withFixture(async ({ base, paths }) => {
    await addChild(paths.orchestratorRoot, "a");
    const target = join(base, "external-order.json");
    await writeFile(target, '["a"]\n', "utf8");
    if (!(await symlinkOrSkip(t, target, join(paths.orchestratorRoot, "order.json")))) return;

    await assert.rejects(() => loadHierarchy(paths.orchestratorRoot), /order\.json|Symlink\/junction entry/);
  });
});

test("validates every order file before writing any reconciliation", async () => {
  await withFixture(async ({ paths }) => {
    const left = await addChild(paths.orchestratorRoot, "left");
    const right = await addChild(paths.orchestratorRoot, "right");
    await addChild(left, "a");
    await addChild(right, "b");
    await writeFile(join(paths.orchestratorRoot, "order.json"), '["left","right"]\n', "utf8");
    await writeFile(join(left, "order.json"), "[]\n", "utf8");
    await writeFile(join(right, "order.json"), "{broken", "utf8");

    await assert.rejects(() => loadHierarchy(paths.orchestratorRoot), /Invalid JSON in order\.json/);
    assert.equal(await readFile(join(left, "order.json"), "utf8"), "[]\n");
  });
});
