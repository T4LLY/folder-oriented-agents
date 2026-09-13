import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

function fail(message) {
  console.error(`OpenCode contract verification failed: ${message}`);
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
    `Usage: node scripts/verify-opencode-contract.mjs <OpenCode source root>\n` +
      `or set OPENCODE_SOURCE_DIR. The root must contain packages/opencode/package.json.`,
  );
  process.exit(2);
}

try {
  const packageJson = JSON.parse(await read(sourceRoot, "packages/opencode/package.json"));
  const detectedVersion =
    typeof packageJson.version === "string" && packageJson.version.length > 0
      ? packageJson.version
      : "unknown";

  const task = await read(sourceRoot, "packages/opencode/src/tool/task.ts");
  const registry = await read(sourceRoot, "packages/opencode/src/tool/registry.ts");
  const agent = await read(sourceRoot, "packages/opencode/src/agent/agent.ts");
  const globalPaths = await read(sourceRoot, "packages/core/src/global.ts");
  const pluginTypes = await read(sourceRoot, "packages/plugin/src/index.ts");
  const request = await read(sourceRoot, "packages/opencode/src/session/llm/request.ts");
  const prompt = await read(sourceRoot, "packages/opencode/src/session/prompt.ts");
  const sdkTypes = await read(sourceRoot, "packages/sdk/js/src/gen/types.gen.ts");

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

  const globalPathChecks = [
    ["OpenCode application directory name", /const app = ["']opencode["']/],
    ["XDG-based global config root", /const config = path\.join\(xdgConfig!, app\)/],
  ];

  const pluginInputChecks = [
    ["PluginInput client", /export type PluginInput = \{[\s\S]*client:/],
    ["PluginInput directory", /export type PluginInput = \{[\s\S]*directory:\s*string/],
    ["PluginInput worktree", /export type PluginInput = \{[\s\S]*worktree:\s*string/],
  ];

  const inferenceHookChecks = [
    ["plugin dispose hook", /dispose\?:\s*\(\)\s*=>\s*Promise<void>/],
    ["plugin event hook", /event\?:\s*\(input:\s*\{\s*event:\s*Event\s*\}\)\s*=>\s*Promise<void>/],
    ["chat.params hook", /"chat\.params"\?:/],
    ["chat.params resolved model input", /sessionID:\s*string;\s*agent:\s*string;\s*model:\s*Model;\s*provider:/],
    ["tool.execute.before hook", /"tool\.execute\.before"\?:/],
  ];

  const requestChecks = [
    ["chat.params trigger before prepared request return", /input\.plugin\.trigger\(\s*"chat\.params"[\s\S]*sessionID:\s*input\.sessionID[\s\S]*model:\s*input\.model[\s\S]*provider:\s*input\.provider/],
  ];

  const promptChecks = [
    ["Task tool.execute.before trigger", /plugin\.trigger\(\s*"tool\.execute\.before",\s*\{\s*tool:\s*TaskTool\.id,\s*sessionID/],
  ];

  const eventChecks = [
    ["session.idle event", /type:\s*"session\.idle"[\s\S]*sessionID:\s*string/],
    ["session.status idle event", /type:\s*"session\.status"[\s\S]*status:\s*SessionStatus/],
    ["session.deleted event", /type:\s*"session\.deleted"[\s\S]*info:\s*Session/],
    ["session.error event", /type:\s*"session\.error"[\s\S]*sessionID\?:\s*string/],
  ];

  for (const [description, pattern] of taskChecks) assertMatch("task.ts", task, description, pattern);
  for (const [description, pattern] of registryChecks) assertMatch("registry.ts", registry, description, pattern);
  for (const [description, pattern] of agentChecks) assertMatch("agent.ts", agent, description, pattern);
  for (const [description, pattern] of globalPathChecks)
    assertMatch("packages/core/src/global.ts", globalPaths, description, pattern);
  for (const [description, pattern] of pluginInputChecks)
    assertMatch("packages/plugin/src/index.ts", pluginTypes, description, pattern);
  for (const [description, pattern] of inferenceHookChecks)
    assertMatch("packages/plugin/src/index.ts", pluginTypes, description, pattern);
  for (const [description, pattern] of requestChecks) assertMatch("request.ts", request, description, pattern);
  for (const [description, pattern] of promptChecks) assertMatch("prompt.ts", prompt, description, pattern);
  for (const [description, pattern] of eventChecks)
    assertMatch("packages/sdk/js/src/gen/types.gen.ts", sdkTypes, description, pattern);

  console.log("OpenCode standard Task + inference hook + global config path contract: PASS");
  console.log(`Verified OpenCode source version: ${detectedVersion}`);
  console.log(`Verified source root: ${resolve(sourceRoot)}`);
} catch (error) {
  fail(error instanceof Error ? error.message : String(error));
}
