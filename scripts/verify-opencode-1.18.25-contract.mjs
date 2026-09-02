import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const EXPECTED_VERSION = "1.18.25";

function fail(message) {
  console.error(`OpenCode ${EXPECTED_VERSION} contract verification failed: ${message}`);
  process.exitCode = 1;
}

function assertMatch(sourceName, source, description, pattern) {
  if (pattern.test(source)) return;
  throw new Error(`${sourceName}: missing contract evidence for ${description}`);
}

async function read(root, path) {
  return readFile(resolve(root, path), "utf8");
}

const sourceRoot = process.argv[2] ?? process.env.OPENCODE_SOURCE_DIR;
if (!sourceRoot) {
  console.error(
    `Usage: node scripts/verify-opencode-${EXPECTED_VERSION}-contract.mjs <OpenCode source root>\n` +
      `or set OPENCODE_SOURCE_DIR. The root must contain packages/opencode/package.json.`,
  );
  process.exit(2);
}

try {
  const packageJson = JSON.parse(await read(sourceRoot, "packages/opencode/package.json"));
  if (packageJson.version !== EXPECTED_VERSION) {
    throw new Error(
      `packages/opencode/package.json version is ${JSON.stringify(packageJson.version)}, expected ${EXPECTED_VERSION}`,
    );
  }

  const task = await read(sourceRoot, "packages/opencode/src/tool/task.ts");
  const registry = await read(sourceRoot, "packages/opencode/src/tool/registry.ts");
  const agent = await read(sourceRoot, "packages/opencode/src/agent/agent.ts");

  const taskChecks = [
    ["subagent_type parameter", /subagent_type:\s*Schema\.String/],
    ["task_id resume parameter", /task_id:\s*Schema\.optional\(Schema\.String\)/],
    ["background parameter", /background:\s*Schema\.optional\(Schema\.Boolean\)/],
    ["parent ancestry depth traversal", /while\s*\(current\.parentID\)/],
    ["subagent_depth enforcement", /depth\s*>=\s*\(cfg\.subagent_depth\s*\?\?\s*1\)/],
    ["task permission request", /permission:\s*id[\s\S]*patterns:\s*\[params\.subagent_type\]/],
    ["Agent resolution", /agent\.get\(params\.subagent_type\)/],
    ["task_id Session resume", /params\.task_id[\s\S]*sessions\.get\(SessionID\.make\(params\.task_id\)\)/],
    ["child Session parentID", /sessions\.create\(\{[\s\S]*parentID:\s*ctx\.sessionID/],
    ["child permission derivation", /deriveSubagentSessionPermission\(/],
    ["child model override or parent model inheritance", /const model = next\.model \?\? \{[\s\S]*modelID:\s*msg\.info\.modelID[\s\S]*providerID:\s*msg\.info\.providerID/],
    ["parent variant inheritance", /variant:\s*next\.model\s*\?\s*undefined\s*:\s*variant/],
    ["Task error propagation", /Subagent failed \(task_id:/],
    ["foreground child cancel operation", /const cancel = ops\.cancel\(nextSession\.id\)/],
    ["foreground abort listener", /ctx\.abort\.addEventListener\("abort",\s*onAbort\)/],
    ["background execution", /background\.start\(\{/],
  ];

  const registryChecks = [
    ["non-primary Agent catalog", /agents\.list\(\)\)\.filter\(\(item\)\s*=>\s*item\.mode\s*!==\s*"primary"\)/],
    ["permission.task catalog filtering", /Permission\.evaluate\("task",\s*item\.name,\s*agent\.permission\)\.action\s*!==\s*"deny"/],
    ["lexical Agent catalog ordering", /filtered\.toSorted\(\(a,\s*b\)\s*=>\s*a\.name\.localeCompare\(b\.name\)\)/],
    ["Agent description catalog text", /item\.description\s*\?\?/],
  ];

  const agentChecks = [
    ["config.agent application", /Object\.entries\(cfg\.agent\s*\?\?\s*\{\}\)/],
    ["model application", /if\s*\(value\.model\)\s*item\.model\s*=\s*Provider\.parseModel\(value\.model\)/],
    ["variant application", /item\.variant\s*=\s*value\.variant\s*\?\?\s*item\.variant/],
    ["prompt application", /item\.prompt\s*=\s*value\.prompt\s*\?\?\s*item\.prompt/],
    ["description application", /item\.description\s*=\s*value\.description\s*\?\?\s*item\.description/],
    ["mode application", /item\.mode\s*=\s*value\.mode\s*\?\?\s*item\.mode/],
    ["permission application", /Permission\.fromConfig\(value\.permission\s*\?\?\s*\{\}\)/],
  ];

  for (const [description, pattern] of taskChecks) assertMatch("task.ts", task, description, pattern);
  for (const [description, pattern] of registryChecks) assertMatch("registry.ts", registry, description, pattern);
  for (const [description, pattern] of agentChecks) assertMatch("agent.ts", agent, description, pattern);

  console.log(`OpenCode ${EXPECTED_VERSION} standard Task contract: PASS`);
  console.log(`Verified source root: ${resolve(sourceRoot)}`);
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}
