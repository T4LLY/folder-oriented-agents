import { readFile, readdir } from "node:fs/promises";
import { dirname, extname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const srcRoot = join(root, "src");
const LOC_HARD_CEILING = 1_200;
const OPENCODE_PLUGIN_SPECIFIER = "*";

const forbiddenSourcePatterns = [
  ["custom delegate_parallel", /\bdelegate_parallel\b/],
  ["AgentResult runtime contract", /\bAgentResult\b/],
  ["ChildSupervisor", /\bChildSupervisor\b/],
  ["HostAdapter", /\bHostAdapter\b/],
  ["InvocationContextStore", /\bInvocationContextStore\b/],
  ["WriteClaimRegistry", /\bWriteClaimRegistry\b/],
  ["dynamic hierarchy system transform", /experimental\.chat\.system\.transform/],
  ["dynamic Available Children block", /Available Children/],
  ["FOA resource-policy.json", /resource-policy\.json/],
  ["FOA runtime config.json", /(?:^|["'`/\\])config\.json(?:["'`]|$)/m],
  ["startup client.path.get", /\bclient\.path\.get\s*\(/],
  ["filesystem hot reload", /\bwatchFile\s*\(|\bwatch\s*\(/],
  ["chokidar hot reload", /\bchokidar\b/],
];

function fail(violations) {
  for (const violation of violations) console.error(`final audit: ${violation}`);
  process.exitCode = 1;
}

async function collectFiles(directory) {
  const files = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await collectFiles(path)));
    else if (entry.isFile()) files.push(path);
  }
  return files;
}

function importSpecifiers(source) {
  const values = [];
  const pattern = /(?:from\s+|import\s*\()\s*["']([^"']+)["']/g;
  for (const match of source.matchAll(pattern)) values.push(match[1]);
  return values;
}

function isPrivateOpenCodeImport(specifier) {
  if (specifier === "@opencode-ai/plugin") return false;
  if (specifier.startsWith("@opencode-ai/")) return true;
  if (specifier.startsWith("@/")) return true;
  if (specifier.includes("packages/opencode/")) return true;
  if (specifier.includes("packages/plugin/")) return true;
  return /(?:^|\/)opencode\/src\//.test(specifier);
}

const violations = [];
const sourceFiles = (await collectFiles(srcRoot)).filter((file) => extname(file) === ".ts");
let productionLoc = 0;

for (const file of sourceFiles) {
  const source = await readFile(file, "utf8");
  productionLoc += source.split(/\r?\n/).filter((line) => line.trim().length > 0).length;

  for (const [description, pattern] of forbiddenSourcePatterns) {
    if (pattern.test(source)) {
      violations.push(`${description} exists in ${relative(root, file)}`);
    }
  }

  const sourcePath = relative(root, file).replaceAll("\\", "/");
  if (sourcePath !== "src/config/preset.ts") {
    if (/XDG_CONFIG_HOME/.test(source)) {
      violations.push(`XDG config path resolution exists outside src/config/preset.ts in ${sourcePath}`);
    }
    if (/\bhomedir\s*\(/.test(source)) {
      violations.push(`homedir config path resolution exists outside src/config/preset.ts in ${sourcePath}`);
    }
  }

  for (const specifier of importSpecifiers(source)) {
    if (isPrivateOpenCodeImport(specifier)) {
      violations.push(`private OpenCode import ${JSON.stringify(specifier)} in ${relative(root, file)}`);
    }
  }
}

if (productionLoc > LOC_HARD_CEILING) {
  violations.push(`production LOC ${productionLoc} exceeds hard ceiling ${LOC_HARD_CEILING}`);
}

const packageJson = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
const productionDependencies = packageJson.dependencies ?? {};
const productionDependencyNames = Object.keys(productionDependencies).sort();
if (
  productionDependencyNames.length !== 1 ||
  productionDependencyNames[0] !== "@opencode-ai/plugin" ||
  productionDependencies["@opencode-ai/plugin"] !== OPENCODE_PLUGIN_SPECIFIER
) {
  violations.push(
    `production dependencies must be exactly unversioned @opencode-ai/plugin@${OPENCODE_PLUGIN_SPECIFIER}`,
  );
}

const packageLock = JSON.parse(await readFile(join(root, "package-lock.json"), "utf8"));
const lockRootDependencies = packageLock.packages?.[""]?.dependencies ?? {};
if (
  Object.keys(lockRootDependencies).length !== 1 ||
  lockRootDependencies["@opencode-ai/plugin"] !== OPENCODE_PLUGIN_SPECIFIER
) {
  violations.push(
    `lockfile root dependencies must use @opencode-ai/plugin@${OPENCODE_PLUGIN_SPECIFIER}`,
  );
}

if (violations.length > 0) {
  fail(violations);
} else {
  console.log(`final audit: production LOC ${productionLoc}/${LOC_HARD_CEILING} nonblank`);
  console.log(`final audit: production dependency @opencode-ai/plugin@${OPENCODE_PLUGIN_SPECIFIER}`);
  console.log("final audit: private OpenCode imports 0");
  console.log("final audit: PASS");
}
