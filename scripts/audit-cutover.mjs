import { access, readFile, readdir } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));

const forbiddenDirectories = [
  "src/adapters",
  "src/core",
  "src/delegation",
  "src/diagnostics",
  "src/host",
  "src/persistence",
  "src/runtime",
  "src/scheduler",
  "src/task",
];

const forbiddenFiles = [
  "src/config/config-location.ts",
  "src/config/load.ts",
  "src/config/schema.ts",
  "src/config/types.ts",
  "src/hierarchy/prompt-composer.ts",
  "src/hierarchy/registry.ts",
  "src/types/bun-sqlite.d.ts",
];

const forbiddenRuntimeSymbols = [
  "AttemptRunner",
  "ChildSupervisor",
  "DelegationService",
  "ExecutionRepository",
  "ExecutionStore",
  "HierarchyScheduler",
  "HostAdapter",
  "InvocationContextStore",
  "RecoveryAdapter",
  "WriteClaimRegistry",
  "delegate_parallel",
];

const forbiddenDependencies = [
  "@libsql/client",
  "better-sqlite3",
  "bun:sqlite",
  "p-queue",
  "sqlite",
  "sqlite3",
];

async function exists(path) {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function collectFiles(directory) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectFiles(path)));
    } else if (entry.isFile()) {
      files.push(path);
    }
  }
  return files;
}

const violations = [];

for (const path of [...forbiddenDirectories, ...forbiddenFiles]) {
  if (await exists(join(root, path))) {
    violations.push(`legacy path exists: ${path}`);
  }
}

for (const file of await collectFiles(join(root, "src"))) {
  const source = await readFile(file, "utf8");
  for (const symbol of forbiddenRuntimeSymbols) {
    if (source.includes(symbol)) {
      violations.push(`legacy runtime symbol ${symbol} exists in ${relative(root, file)}`);
    }
  }
}

const packageJson = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
for (const section of ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"]) {
  const dependencies = packageJson[section] ?? {};
  for (const name of forbiddenDependencies) {
    if (Object.hasOwn(dependencies, name)) {
      violations.push(`forbidden dependency ${name} exists in package.json ${section}`);
    }
  }
}

const packageLock = JSON.parse(await readFile(join(root, "package-lock.json"), "utf8"));
for (const packagePath of Object.keys(packageLock.packages ?? {})) {
  const normalized = packagePath.replaceAll("\\", "/");
  for (const name of forbiddenDependencies) {
    if (normalized === `node_modules/${name}` || normalized.endsWith(`/node_modules/${name}`)) {
      violations.push(`forbidden dependency ${name} exists in package-lock.json`);
    }
  }
}

if (violations.length > 0) {
  for (const violation of violations) {
    console.error(`cutover audit: ${violation}`);
  }
  process.exitCode = 1;
} else {
  console.log("cutover audit: PASS");
}
