import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { resolvePresetPaths } from "../dist/config/preset.js";
import { canonicalizeMarkdown, compileHierarchyPrompts } from "../dist/hierarchy/compiler.js";
import { loadHierarchy } from "../dist/hierarchy/loader.js";

async function createFixture(rootPrompt = "root prompt\n") {
  const base = await mkdtemp(join(tmpdir(), "foa-phase-e-"));
  const paths = resolvePresetPaths(join(base, "opencode-config"), "default");
  await mkdir(paths.orchestratorRoot, { recursive: true });
  await writeFile(join(paths.orchestratorRoot, "agent.md"), rootPrompt, "utf8");
  await writeFile(join(paths.orchestratorRoot, "settings.json"), "{}\n", "utf8");
  return { base, paths };
}

async function addChild(parentDirectory, id, { agent, description, parent } = {}) {
  const directory = join(parentDirectory, id);
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, "agent.md"), agent ?? `${id} prompt\n`, "utf8");
  await writeFile(join(directory, "description.md"), description ?? `${id} description\n`, "utf8");
  await writeFile(join(directory, "parent.md"), parent ?? `${id} routing\n`, "utf8");
  await writeFile(join(directory, "settings.json"), "{}\n", "utf8");
  return directory;
}

async function withFixture(rootPrompt, run) {
  const fixture = await createFixture(rootPrompt);
  try {
    await run(fixture);
  } finally {
    await rm(fixture.base, { recursive: true, force: true });
  }
}

test("canonicalizes BOM, CRLF, lone CR, and outer whitespace without reformatting body", () => {
  assert.equal(
    canonicalizeMarkdown("\uFEFF  # Heading\r\n\rline  with   spaces\r\n  \r\n"),
    "# Heading\n\nline  with   spaces",
  );
});

test("compiles own agent.md followed by ordered direct-child parent.md fragments", async () => {
  await withFixture("  ROOT\r\n  ", async ({ paths }) => {
    await addChild(paths.orchestratorRoot, "a", { parent: "\uFEFF  A ROUTE\r\n" });
    await addChild(paths.orchestratorRoot, "c", { parent: " C ROUTE\r" });
    await writeFile(join(paths.orchestratorRoot, "order.json"), '["c","a"]\n', "utf8");

    const compiled = compileHierarchyPrompts(await loadHierarchy(paths.orchestratorRoot));

    assert.equal(compiled.root.prompt, "ROOT\n\nC ROUTE\n\nA ROUTE");
    assert.equal(compiled.root.prompt.includes("## Child:"), false);
    assert.deepEqual(compiled.root.childIds, ["c", "a"]);
  });
});

test("does not leak a grandchild parent.md fragment into the grandparent prompt", async () => {
  await withFixture("root\n", async ({ paths }) => {
    const child = await addChild(paths.orchestratorRoot, "child", { parent: "CHILD ROUTE\n" });
    await addChild(child, "grandchild", { parent: "GRANDCHILD ROUTE\n" });

    const compiled = compileHierarchyPrompts(await loadHierarchy(paths.orchestratorRoot));

    assert.equal(compiled.root.prompt, "root\n\nCHILD ROUTE");
    assert.equal(compiled.agents.get("child")?.prompt, "child prompt\n\nGRANDCHILD ROUTE");
    assert.equal(compiled.root.prompt.includes("GRANDCHILD ROUTE"), false);
  });
});

test("canonicalizes description.md and does not expose parent.md on compiled Agents", async () => {
  await withFixture("root\n", async ({ paths }) => {
    await addChild(paths.orchestratorRoot, "worker", {
      description: "\uFEFF  Worker description\r\nsecond line  \r\n",
      parent: "worker route\n",
    });

    const worker = compileHierarchyPrompts(await loadHierarchy(paths.orchestratorRoot)).agents.get("worker");
    assert.equal(worker?.description, "Worker description\nsecond line");
    assert.equal(Object.hasOwn(worker ?? {}, "parentPrompt"), false);
    assert.equal(Object.hasOwn(worker ?? {}, "agentPrompt"), false);
  });
});

test("produces byte-identical compiled prompts for equivalent line endings", async () => {
  const compile = async (rootPrompt, childParent) => {
    const fixture = await createFixture(rootPrompt);
    try {
      await addChild(fixture.paths.orchestratorRoot, "worker", { parent: childParent });
      return compileHierarchyPrompts(await loadHierarchy(fixture.paths.orchestratorRoot)).root.prompt;
    } finally {
      await rm(fixture.base, { recursive: true, force: true });
    }
  };

  const lf = await compile("root\nline\n", "route\nline\n");
  const crlf = await compile("root\r\nline\r\n", "route\r\nline\r\n");
  const cr = await compile("root\rline\r", "route\rline\r");

  assert.equal(crlf, lf);
  assert.equal(cr, lf);
  assert.equal(lf, "root\nline\n\nroute\nline");
});

test("keeps compiled hierarchy readonly and preserves order/maxDepth/settings", async () => {
  await withFixture("root\n", async ({ paths }) => {
    const child = await addChild(paths.orchestratorRoot, "child");
    await addChild(child, "leaf");

    const source = await loadHierarchy(paths.orchestratorRoot);
    const compiled = compileHierarchyPrompts(source);

    assert.equal(Object.isFrozen(compiled), true);
    assert.equal(Object.isFrozen(compiled.root), true);
    assert.equal(Object.isFrozen(compiled.root.childIds), true);
    assert.deepEqual(compiled.ordered.map((agent) => agent.id), source.ordered.map((agent) => agent.id));
    assert.equal(compiled.maxDepth, 2);
    assert.equal(compiled.root.settings, source.root.settings);
  });
});
