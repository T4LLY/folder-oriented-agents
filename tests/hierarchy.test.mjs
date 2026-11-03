import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { resolvePresetPaths } from "../dist/config/preset.js";
import { loadHierarchy } from "../dist/hierarchy/loader.js";

async function createFixture() {
  const base = await mkdtemp(join(tmpdir(), "foa-phase-c-"));
  const config = join(base, "opencode-config");
  const paths = resolvePresetPaths(config, "default");
  await mkdir(paths.orchestratorRoot, { recursive: true });
  await writeFile(join(paths.orchestratorRoot, "agent.md"), "root prompt\n", "utf8");
  await writeFile(join(paths.orchestratorRoot, "settings.json"), "{}\n", "utf8");
  return { base, paths };
}

async function addChild(parentDirectory, id, { agent = `${id} prompt\n`, description = `${id} description\n`, parent = `${id} routing\n`, settings = {} } = {}) {
  const directory = join(parentDirectory, id);
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, "agent.md"), agent, "utf8");
  await writeFile(join(directory, "description.md"), description, "utf8");
  await writeFile(join(directory, "parent.md"), parent, "utf8");
  await writeFile(join(directory, "settings.json"), `${JSON.stringify(settings)}\n`, "utf8");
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

async function symlinkOrSkip(t, target, path, type) {
  try {
    await symlink(target, path, type);
  } catch (error) {
    if (error && typeof error === "object" && ["EPERM", "EACCES", "ENOTSUP"].includes(error.code)) {
      t.skip(`symlink creation unavailable: ${error.code}`);
      return false;
    }
    throw error;
  }
  return true;
}

test("loads root-only hierarchy as immutable compile input", async () => {
  await withFixture(async ({ paths }) => {
    const hierarchy = await loadHierarchy(paths.orchestratorRoot);

    assert.equal(hierarchy.root.id, "orchestrator");
    assert.equal(hierarchy.root.depth, 0);
    assert.deepEqual(hierarchy.root.childIds, []);
    assert.equal(hierarchy.root.description, undefined);
    assert.equal(hierarchy.root.parentPrompt, undefined);
    assert.equal(hierarchy.agents.size, 1);
    assert.deepEqual(hierarchy.ordered.map((agent) => agent.id), ["orchestrator"]);
    assert.equal(hierarchy.maxDepth, 0);
    assert.equal(Object.isFrozen(hierarchy), true);
    assert.equal(Object.isFrozen(hierarchy.root), true);
    assert.equal(Object.isFrozen(hierarchy.root.childIds), true);
  });
});


test("loads settings.jsonc with comments and trailing commas", async () => {
  await withFixture(async ({ paths }) => {
    await rm(join(paths.orchestratorRoot, "settings.json"));
    await writeFile(
      join(paths.orchestratorRoot, "settings.jsonc"),
      `{
  // JSONC settings
  "mode": "all",
  "options": {
    "endpoint": "https://example.com/a//b",
  },
}
`,
      "utf8",
    );

    const hierarchy = await loadHierarchy(paths.orchestratorRoot);
    assert.equal(hierarchy.root.settings.mode, "all");
    assert.deepEqual(hierarchy.root.settings.options, { endpoint: "https://example.com/a//b" });
  });
});

test("rejects an Agent that has both settings.jsonc and settings.json", async () => {
  await withFixture(async ({ paths }) => {
    await writeFile(join(paths.orchestratorRoot, "settings.json"), `{"mode":"primary","temperature":0.2}\n`, "utf8");
    await writeFile(join(paths.orchestratorRoot, "settings.jsonc"), `{"mode":"subagent",}\n`, "utf8");
    await assert.rejects(() => loadHierarchy(paths.orchestratorRoot), (error) => {
      assert.match(error.message, /Agent settings are ambiguous: keep only one of/);
      assert.match(error.message, /settings\.jsonc/);
      assert.match(error.message, /settings\.json\b/);
      return true;
    });

    const child = await addChild(paths.orchestratorRoot, "worker");
    await rm(join(paths.orchestratorRoot, "settings.json"));
    await writeFile(join(child, "settings.jsonc"), "{}\n", "utf8");
    await assert.rejects(() => loadHierarchy(paths.orchestratorRoot), /ambiguous.*worker/s);
  });
});

test("loads settings.jsonc alone and does not fall back on a JSONC parse failure", async () => {
  await withFixture(async ({ paths }) => {
    await rm(join(paths.orchestratorRoot, "settings.json"));
    await writeFile(join(paths.orchestratorRoot, "settings.jsonc"), `{"mode":"subagent",}\n`, "utf8");
    assert.equal((await loadHierarchy(paths.orchestratorRoot)).root.settings.mode, "subagent");

    await writeFile(join(paths.orchestratorRoot, "settings.jsonc"), '{"mode":', "utf8");
    await assert.rejects(() => loadHierarchy(paths.orchestratorRoot), /Invalid JSONC in Agent settings/);
  });
});

test("keeps settings.json strict", async () => {
  await withFixture(async ({ paths }) => {
    await writeFile(join(paths.orchestratorRoot, "settings.json"), `{\n  // forbidden in strict JSON\n  \"mode\": \"all\",\n}\n`, "utf8");
    await assert.rejects(() => loadHierarchy(paths.orchestratorRoot), /Invalid JSON in Agent settings/);
  });
});

test("ignores root description.md and parent.md as specified", async () => {
  await withFixture(async ({ paths }) => {
    await writeFile(join(paths.orchestratorRoot, "description.md"), "unused root description\n", "utf8");
    await writeFile(join(paths.orchestratorRoot, "parent.md"), "unused root routing\n", "utf8");
    const hierarchy = await loadHierarchy(paths.orchestratorRoot);
    assert.equal(hierarchy.root.description, undefined);
    assert.equal(hierarchy.root.parentPrompt, undefined);
    assert.equal(hierarchy.root.agentPrompt, "root prompt\n");
  });
});

test("recursively loads every direct child directory and computes global depth", async () => {
  await withFixture(async ({ paths }) => {
    const explorer = await addChild(paths.orchestratorRoot, "explorer", { settings: { mode: "all" } });
    await addChild(paths.orchestratorRoot, "fixer");
    await addChild(explorer, "tracer");

    const hierarchy = await loadHierarchy(paths.orchestratorRoot);

    assert.deepEqual(hierarchy.root.childIds, ["explorer", "fixer"]);
    assert.equal(hierarchy.agents.get("explorer")?.parentId, "orchestrator");
    assert.equal(hierarchy.agents.get("explorer")?.depth, 1);
    assert.equal(hierarchy.agents.get("explorer")?.description, "explorer description\n");
    assert.equal(hierarchy.agents.get("explorer")?.parentPrompt, "explorer routing\n");
    assert.equal(hierarchy.agents.get("explorer")?.settings.mode, "all");
    assert.deepEqual(hierarchy.agents.get("explorer")?.childIds, ["tracer"]);
    assert.equal(hierarchy.agents.get("tracer")?.depth, 2);
    assert.equal(hierarchy.maxDepth, 2);
    assert.deepEqual(hierarchy.ordered.map((agent) => agent.id), ["orchestrator", "explorer", "tracer", "fixer"]);
  });
});

test("rejects invalid order.json after hierarchy source validation", async () => {
  await withFixture(async ({ paths }) => {
    await addChild(paths.orchestratorRoot, "explorer");
    await writeFile(join(paths.orchestratorRoot, "order.json"), "{not valid json", "utf8");

    await assert.rejects(() => loadHierarchy(paths.orchestratorRoot), /Invalid JSON in order\.json/);
  });
});

test("rejects invalid and reserved Agent IDs", async () => {
  for (const id of ["Upper", "has space", "orchestrator"]) {
    await withFixture(async ({ paths }) => {
      await addChild(paths.orchestratorRoot, id);
      await assert.rejects(() => loadHierarchy(paths.orchestratorRoot), /Invalid Agent ID|reserved/);
    });
  }
});

test("rejects duplicate Agent IDs globally across different parents", async () => {
  await withFixture(async ({ paths }) => {
    const left = await addChild(paths.orchestratorRoot, "left");
    const right = await addChild(paths.orchestratorRoot, "right");
    await addChild(left, "worker");
    await addChild(right, "worker");

    await assert.rejects(() => loadHierarchy(paths.orchestratorRoot), /Duplicate Agent ID/);
  });
});

test("rejects missing, empty, and invalid required Agent files", async () => {
  await withFixture(async ({ paths }) => {
    const child = await addChild(paths.orchestratorRoot, "explorer");
    await rm(join(child, "description.md"));
    await assert.rejects(() => loadHierarchy(paths.orchestratorRoot), /Required Agent file is missing/);
  });

  await withFixture(async ({ paths }) => {
    const child = await addChild(paths.orchestratorRoot, "explorer");
    await writeFile(join(child, "parent.md"), "  \r\n\t", "utf8");
    await assert.rejects(() => loadHierarchy(paths.orchestratorRoot), /Markdown file is empty/);
  });

  await withFixture(async ({ paths }) => {
    await writeFile(join(paths.orchestratorRoot, "settings.json"), "[]", "utf8");
    await assert.rejects(() => loadHierarchy(paths.orchestratorRoot), /settings\.json must contain a JSON object/);
  });

  await withFixture(async ({ paths }) => {
    await rm(join(paths.orchestratorRoot, "agent.md"));
    await mkdir(join(paths.orchestratorRoot, "agent.md"));
    await assert.rejects(() => loadHierarchy(paths.orchestratorRoot), /not a regular file/);
  });
});

test("rejects symlinked Agent directories", async (t) => {
  await withFixture(async ({ base, paths }) => {
    const outside = join(base, "outside-agent");
    await mkdir(outside);
    const linked = join(paths.orchestratorRoot, "linked");
    if (!(await symlinkOrSkip(t, outside, linked, "junction"))) return;

    await assert.rejects(() => loadHierarchy(paths.orchestratorRoot), /Symlink\/junction entry/);
  });
});

test("rejects symlinked required files", async (t) => {
  await withFixture(async ({ base, paths }) => {
    const target = join(base, "agent-target.md");
    await writeFile(target, "external prompt\n", "utf8");
    await rm(join(paths.orchestratorRoot, "agent.md"));
    if (!(await symlinkOrSkip(t, target, join(paths.orchestratorRoot, "agent.md"), "file"))) return;

    await assert.rejects(() => loadHierarchy(paths.orchestratorRoot), /must not be a symlink/);
  });
});

test("ignores dot-prefixed entries but still rejects other invalid child directory names", async (t) => {
  await withFixture(async ({ paths }) => {
    const child = await addChild(paths.orchestratorRoot, "worker");
    await mkdir(join(paths.orchestratorRoot, ".git", "objects"), { recursive: true });
    await mkdir(join(child, ".vscode"), { recursive: true });

    const hierarchy = await loadHierarchy(paths.orchestratorRoot);
    assert.deepEqual(hierarchy.ordered.map((agent) => agent.id), ["orchestrator", "worker"]);
    assert.deepEqual(hierarchy.root.childIds, ["worker"]);
    assert.deepEqual(hierarchy.agents.get("worker").childIds, []);

    // A hidden symlink is never followed, so it does not fail loading either.
    if (await symlinkOrSkip(t, tmpdir(), join(paths.orchestratorRoot, ".linked"), "junction")) {
      await loadHierarchy(paths.orchestratorRoot);
    }

    await mkdir(join(paths.orchestratorRoot, "My Agent"));
    await assert.rejects(() => loadHierarchy(paths.orchestratorRoot), /Invalid Agent ID "My Agent"/);
  });
});
