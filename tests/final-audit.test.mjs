import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const repository = dirname(dirname(fileURLToPath(import.meta.url)));

async function fixture() {
  const root = await mkdtemp(join(repository, "tests", ".foa-final-audit-"));
  await mkdir(join(root, "scripts"));
  await mkdir(join(root, "src"));
  await copyFile(join(repository, "scripts", "audit-final.mjs"), join(root, "scripts", "audit-final.mjs"));
  const deps = {
    "@opencode-ai/plugin": "*",
    "@t4lly/opencode-version-adapter": "^0.4.4",
  };
  await writeFile(join(root, "package.json"), JSON.stringify({ dependencies: deps }));
  await writeFile(join(root, "package-lock.json"), JSON.stringify({ packages: {
    "": { dependencies: deps },
    "node_modules/@opencode-ai/plugin": { version: "1.18.25" },
    "node_modules/@t4lly/opencode-version-adapter": { version: "0.4.4" },
  } }));
  await writeFile(join(root, "src", "large.ts"), Array.from({ length: 1401 }, (_, i) => `export const value${i} = ${i};`).join("\n"));
  return root;
}

function audit(root) {
  return spawnSync(process.execPath, [join(root, "scripts", "audit-final.mjs")], {
    cwd: root,
    encoding: "utf8",
    timeout: 10000,
  });
}

test("final audit has no aggregate LOC ceiling but retains the safety checks", async (t) => {
  const root = await fixture();
  t.after(async () => rm(root, { recursive: true, force: true }));
  const clean = audit(root);
  assert.equal(clean.status, 0, clean.stderr);
  assert.match(clean.stdout, /final audit: PASS/);

  await writeFile(join(root, "src", "private.ts"), 'import "@opencode-ai/private";');
  const privateImport = audit(root);
  assert.equal(privateImport.status, 1);
  assert.match(privateImport.stderr, /private OpenCode import/);

  await rm(join(root, "src", "private.ts"));
  const manifest = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
  manifest.dependencies.unapproved = "1.0.0";
  await writeFile(join(root, "package.json"), JSON.stringify(manifest));
  const extraDependency = audit(root);
  assert.equal(extraDependency.status, 1);
  assert.match(extraDependency.stderr, /production dependencies/);
});

test("final audit checks manifest/lock agreement without an OVA release pin", async (t) => {
  const root = await fixture();
  t.after(async () => rm(root, { recursive: true, force: true }));
  assert.equal(audit(root).status, 0);
  const lock = JSON.parse(await readFile(join(root, "package-lock.json"), "utf8"));
  lock.packages[""].dependencies["@t4lly/opencode-version-adapter"] = "^0.4.3";
  await writeFile(join(root, "package-lock.json"), JSON.stringify(lock));
  const mismatch = audit(root);
  assert.equal(mismatch.status, 1);
  assert.match(mismatch.stderr, /lockfile root dependencies/);
});


test("final audit allows real built-ins, internal modules, OVA and public host types", async (t) => {
  const root = await fixture();
  t.after(async () => rm(root, { recursive: true, force: true }));
  await writeFile(join(root, "src", "allowed.ts"), `
    import "node:fs/promises";
    import "path";
    import "./large.js";
    import type { Plugin } from "@opencode-ai/plugin";
    export type { Hooks } from "@opencode-ai/plugin";
    type Host = import("@opencode-ai/plugin").Plugin;
    import { type PluginInput } from "@opencode-ai/plugin";
    import "@t4lly/opencode-version-adapter";
    import "@t4lly/opencode-version-adapter/tui";
    const example = 'import "unapproved"';
    // import "unapproved";
  `);
  const result = audit(root);
  assert.equal(result.status, 0, result.stderr);
});

test("final audit rejects unapproved module references in source and emitted JS", async (t) => {
  const root = await fixture();
  t.after(async () => rm(root, { recursive: true, force: true }));
  const source = join(root, "src", "bad.ts");
  for (const [code, diagnostic] of [
    ['import "@t4lly/opencode-version-adapter/private";', /unapproved module import/],
    ['import "unapproved-runtime-package";', /unapproved module import/],
    ['export * from "unapproved";', /unapproved module import/],
    ['import(/* comment */ `unapproved`);', /unapproved module import/],
    ['import(variable);', /non-literal module import/],
    ['require("unapproved");', /unapproved module import/],
    ['import other = require("unapproved");', /unapproved module import/],
    ['type X = import("@opencode-ai/private").X;', /private OpenCode import/],
    ['import "@opencode-ai/plugin";', /unapproved module import/],
    ['import "node:not-a-real-builtin";', /unapproved module import/],
    ['import "../node_modules/unapproved/index.js";', /unapproved module import/],
  ]) {
    await writeFile(source, code);
    const result = audit(root);
    assert.equal(result.status, 1, `${code}: ${result.stdout} ${result.stderr}`);
    assert.match(result.stderr, diagnostic, code);
  }
  await rm(source);
  await mkdir(join(root, "dist"));
  await writeFile(join(root, "dist", "bad.js"), 'import "@opencode-ai/plugin";');
  const built = audit(root);
  assert.equal(built.status, 1, built.stderr);
  assert.match(built.stderr, /unapproved module import.*dist/);
});

test("final audit checks actual resolved versions against npm ranges", async (t) => {
  const root = await fixture();
  t.after(async () => rm(root, { recursive: true, force: true }));
  const manifestPath = join(root, "package.json");
  const lockPath = join(root, "package-lock.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  const lock = JSON.parse(await readFile(lockPath, "utf8"));
  const name = "@t4lly/opencode-version-adapter";
  const entry = lock.packages[`node_modules/${name}`];
  for (const [range, version, expected] of [
    ["^0.4.4", "0.0.1", 1],
    ["^0.4.4", "0.4.9", 0],
    ["^0.4.4", "0.5.0", 1],
    ["^1.2.0 || ~2.3.0", "2.3.9", 0],
    ["^1.2.0 || ~2.3.0", "2.4.0", 1],
    ["^1.2.0", "1.3.0-beta.1", 1],
    ["^1.2.0-beta.1", "1.2.0-beta.2", 0],
    ["^1.2.0", "invalid", 1],
    ["^1.2.0", undefined, 1],
  ]) {
    manifest.dependencies[name] = range;
    lock.packages[""].dependencies[name] = range;
    entry.version = version;
    await writeFile(manifestPath, JSON.stringify(manifest));
    await writeFile(lockPath, JSON.stringify(lock));
    const result = audit(root);
    assert.equal(result.status, expected, `${range} / ${version}: ${result.stdout} ${result.stderr}`);
    if (expected) assert.match(result.stderr, /lockfile resolved version/);
  }
  entry.version = "1.2.0";
  delete lock.packages["node_modules/@opencode-ai/plugin"];
  await writeFile(lockPath, JSON.stringify(lock));
  const missing = audit(root);
  assert.equal(missing.status, 1);
  assert.match(missing.stderr, /lockfile resolved version for @opencode-ai\/plugin/);
});
