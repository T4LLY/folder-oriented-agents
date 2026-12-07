import { readFile, readdir } from "node:fs/promises";
import { isBuiltin } from "node:module";
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from "node:path";
import semver from "semver";
import ts from "typescript";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const srcRoot = join(root, "src");
const distRoot = join(root, "dist");
const OVA = "@t4lly/opencode-version-adapter";
const APPROVED_PRODUCTION_DEPENDENCIES = Object.freeze([
  "@opencode-ai/plugin",
  "@t4lly/opencode-version-adapter",
]);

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

// Use the compiler parser rather than matching strings/comments with a regexp.
function importSpecifiers(source, file) {
  const syntax = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
  const values = [];
  const add = (node, typeOnly = false) => values.push({
    specifier: node && ts.isStringLiteralLike(node) ? node.text : undefined,
    typeOnly,
  });
  function visit(node) {
    if (ts.isImportDeclaration(node)) {
      const clause = node.importClause;
      const bindings = clause?.namedBindings;
      const typeOnly = clause?.isTypeOnly || (bindings && ts.isNamedImports(bindings) &&
        !clause.name && bindings.elements.length > 0 && bindings.elements.every((item) => item.isTypeOnly));
      add(node.moduleSpecifier, typeOnly);
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier) {
      const clause = node.exportClause;
      add(node.moduleSpecifier, node.isTypeOnly || (clause && ts.isNamedExports(clause) &&
        clause.elements.length > 0 && clause.elements.every((item) => item.isTypeOnly)));
    } else if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) {
      add(node.moduleReference.expression, node.isTypeOnly);
    } else if (ts.isImportTypeNode(node)) {
      add(ts.isLiteralTypeNode(node.argument) ? node.argument.literal : undefined, true);
    } else if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
      (ts.isIdentifier(node.expression) && node.expression.text === "require"))) {
      add(node.arguments[0]);
    }
    ts.forEachChild(node, visit);
  }
  visit(syntax);
  return values;
}

function isInternalRelative(specifier, file, treeRoot) {
  if (!/^(?:\.\.?)(?:\/|$)/.test(specifier) || specifier.includes("\\")) return false;
  const path = relative(treeRoot, resolve(dirname(file), specifier));
  return path !== ".." && !path.startsWith(`..${sep}`) && !isAbsolute(path) &&
    !path.split(sep).includes("node_modules");
}

function auditImports(source, file, treeRoot, allowHostTypes) {
  const location = relative(root, file);
  for (const { specifier, typeOnly } of importSpecifiers(source, file)) {
    if (specifier === undefined) {
      violations.push(`non-literal module import in ${location}`);
    } else if (isPrivateOpenCodeImport(specifier)) {
      violations.push(`private OpenCode import ${JSON.stringify(specifier)} in ${location}`);
    } else if (!isInternalRelative(specifier, file, treeRoot) && !isBuiltin(specifier) &&
      specifier !== OVA && specifier !== `${OVA}/tui` && !(allowHostTypes && typeOnly && specifier === "@opencode-ai/plugin")) {
      violations.push(`unapproved module import ${JSON.stringify(specifier)} in ${location}`);
    }
  }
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

for (const file of sourceFiles) {
  const source = await readFile(file, "utf8");

  const sourcePath = relative(root, file).replaceAll("\\", "/");
  for (const [description, pattern] of forbiddenSourcePatterns) {
    if (description === "FOA runtime config.json" && sourcePath === "src/config/preset-selection.ts") continue;
    if (pattern.test(source)) {
      violations.push(`${description} exists in ${relative(root, file)}`);
    }
  }

  if (sourcePath !== "src/config/preset.ts") {
    if (/XDG_CONFIG_HOME/.test(source)) {
      violations.push(`XDG config path resolution exists outside src/config/preset.ts in ${sourcePath}`);
    }
    if (/\bhomedir\s*\(/.test(source)) {
      violations.push(`homedir config path resolution exists outside src/config/preset.ts in ${sourcePath}`);
    }
  }

  auditImports(source, file, srcRoot, true);
}

// Standalone source audits can run before build; npm run check builds dist first.
let builtFiles = [];
try {
  builtFiles = await collectFiles(distRoot);
} catch (error) {
  if (error.code !== "ENOENT" || error.path !== distRoot) throw error;
}
for (const file of builtFiles.filter((file) => [".js", ".mjs", ".cjs"].includes(extname(file)))) {
  auditImports(await readFile(file, "utf8"), file, distRoot, false);
}

const packageJson = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
const productionDependencies = packageJson.dependencies ?? {};
if (JSON.stringify(Object.keys(productionDependencies).sort()) !==
    JSON.stringify([...APPROVED_PRODUCTION_DEPENDENCIES].sort()) ||
    productionDependencies["@opencode-ai/plugin"] !== "*") {
  violations.push(
    `production dependencies must contain exactly ${JSON.stringify(APPROVED_PRODUCTION_DEPENDENCIES)}, with @opencode-ai/plugin@*`,
  );
}

const packageLock = JSON.parse(await readFile(join(root, "package-lock.json"), "utf8"));
const lockRootDependencies = packageLock.packages?.[""]?.dependencies ?? {};
if (Object.keys(lockRootDependencies).length !== Object.keys(productionDependencies).length ||
    Object.entries(productionDependencies).some(([name, range]) => lockRootDependencies[name] !== range)) {
  violations.push("lockfile root dependencies must equal package.json dependencies");
}
for (const name of APPROVED_PRODUCTION_DEPENDENCIES) {
  const range = productionDependencies[name];
  const version = packageLock.packages?.[`node_modules/${name}`]?.version;
  if (typeof range !== "string" || typeof version !== "string" || !semver.valid(version) ||
      !semver.validRange(range) || !semver.satisfies(version, range)) {
    violations.push(`lockfile resolved version for ${name} (${JSON.stringify(version)}) does not satisfy ${JSON.stringify(range)}`);
  }
}

if (violations.length > 0) {
  fail(violations);
} else {
  console.log("final audit: approved production dependency surface PASS");
  console.log("final audit: private OpenCode imports 0; module allowlist PASS");
  console.log("final audit: PASS");
}
