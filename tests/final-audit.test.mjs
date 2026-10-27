import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

const repository = dirname(dirname(fileURLToPath(import.meta.url)));

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), "foa-final-audit-"));
  await mkdir(join(root, "scripts"));
  await mkdir(join(root, "src"));
  await copyFile(join(repository, "scripts", "audit-final.mjs"), join(root, "scripts", "audit-final.mjs"));
  const deps = {
    "@opencode-ai/plugin": "*",
    "@t4lly/opencode-version-adapter": "^0.4.4",
  };
  await writeFile(join(root, "package.json"), JSON.stringify({ dependencies: deps }));
  await writeFile(join(root, "package-lock.json"), JSON.stringify({ packages: { "": { dependencies: deps } } }));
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
