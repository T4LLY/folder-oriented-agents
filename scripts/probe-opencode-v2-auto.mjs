import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { extname, join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";

const ROOT = resolve(import.meta.dirname, "..");
const SERVICE_ID = "folder-oriented-agents";
const PLUGIN_ENTRY = "folder-oriented-agents.js";

export function parseAutoArgs(args) {
  const options = { reload: true };
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--no-reload") options.reload = false;
    else if (args[i] === "--executable") {
      if (!args[i + 1] || args[i + 1].startsWith("--")) throw Error("--executable requires a file path");
      options.executable = resolve(args[++i]);
    } else throw Error(`Unknown argument: ${args[i]} (expected --no-reload or --executable PATH)`);
  }
  return options;
}

export function findV2Executable(options, { platform = process.platform, env = process.env } = {}) {
  const executable = options.executable ?? (platform === "win32"
    ? join(env.LOCALAPPDATA ?? "", "opencode2", "node_modules", "@opencode", "cli", "bin", "opencode.exe")
    : "opencode2");
  if ([".cmd", ".bat", ".ps1"].includes(extname(executable).toLowerCase())) {
    throw Error("Use the actual OpenCode 2 executable, not a command wrapper that can override XDG_CONFIG_HOME");
  }
  if ((options.executable || platform === "win32") && !existsSync(executable)) {
    throw Error(`OpenCode 2 executable not found: ${executable}. Supply --executable with the actual opencode.exe path.`);
  }
  return executable;
}

/** Load the built entrypoint through isolated OpenCode plugin discovery, not package resolution. */
export async function writeProbePluginEntry(configDirectory) {
  const directory = join(configDirectory, "plugins");
  await mkdir(directory, { recursive: true });
  const path = join(directory, PLUGIN_ENTRY);
  const moduleUrl = pathToFileURL(join(ROOT, "dist", "index.js")).href;
  await writeFile(path, `export { default } from ${JSON.stringify(moduleUrl)};\n`);
  return path;
}

export async function createProbeFixture(configHome) {
  const root = join(configHome, "opencode", SERVICE_ID, "presets", "default", "orchestrator");
  const child = join(root, "foa-probe-child");
  const grandchild = join(child, "foa-probe-grandchild");
  for (const directory of [root, child, grandchild]) {
    await mkdir(directory, { recursive: true });
    await writeFile(join(directory, "settings.json"), "{}\n");
    await writeFile(join(directory, "agent.md"), `Native probe: ${directory === root ? "orchestrator" : directory === child ? "child" : "grandchild"}.\n`);
    if (directory !== root) {
      await writeFile(join(directory, "parent.md"), "Delegate this task.\n");
      await writeFile(join(directory, "description.md"), "Native probe child agent.\n");
    }
  }
  return root;
}

/** Give the reloaded generation a distinct prompt so a stale generation cannot pass. */
export async function markReloadGeneration(orchestratorRoot) {
  await writeFile(join(orchestratorRoot, "agent.md"), `Native probe: orchestrator (reload ${randomBytes(8).toString("hex")}).
`);
}

async function reservePort() {
  const server = createServer();
  try {
    await new Promise((resolveReady, reject) => {
      server.once("error", reject);
      server.listen(0, "127.0.0.1", resolveReady);
    });
    return server.address().port;
  } finally {
    await new Promise((resolveClosed) => server.close(resolveClosed));
  }
}

export async function stopV2Server(child, { platform = process.platform } = {}) {
  if (child.exitCode !== null || child.signalCode !== null || !child.pid) return;
  if (platform === "win32") {
    spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
  } else child.kill("SIGTERM");
  await Promise.race([
    new Promise((done) => child.once("exit", done)),
    sleep(3000),
  ]);
  if (child.exitCode === null && child.signalCode === null) child.kill("SIGKILL");
}

/** Wait for actual plugin activation; distinguish configuration discovery from setup failure. */
export async function awaitActive(url, password, child, getLog, signal, {
  expectedPluginEntry,
  fetcher = fetch,
  timeoutMs = 45000,
  intervalMs = 250,
  now = Date.now,
  pause = sleep,
} = {}) {
  const auth = `Basic ${Buffer.from(`opencode:${password}`).toString("base64")}`;
  const headers = { authorization: auth };
  const deadline = now() + timeoutMs;
  let readySince;
  let latest = "Plugin API has not responded";
  let diagnosticCollected = false;
  let diagnostic = "";
  while (now() < deadline) {
    if (signal.aborted) throw Error("Native probe interrupted");
    if (child.exitCode !== null || child.signalCode !== null) {
      throw Error(`OpenCode 2 exited before becoming ready.\n${getLog()}`);
    }
    try {
      const response = await fetcher(`${url}/api/plugin`, {
        headers,
        signal: AbortSignal.timeout(1500),
      });
      if (response.status === 401 || response.status === 403) {
        throw Error(`Local test-server authentication failed: HTTP ${response.status}`);
      }
      if (!response.ok) {
        latest = `GET /api/plugin: HTTP ${response.status}`;
      } else {
        const plugins = await response.json();
        if (!Array.isArray(plugins?.data)) throw Error("Invalid plugin.list response");
        const foa = plugins.data.find((item) => item?.id === SERVICE_ID);
        if (foa?.state?.status === "active") return;
        if (foa?.state?.status === "failed") {
          throw Error(`FOA setup failed: ${JSON.stringify(foa.state.error ?? "unknown error")}`);
        }
        latest = foa
          ? `FOA state: ${foa.state?.status ?? "unknown"}`
          : `FOA not registered (API location: ${plugins.location?.directory ?? "unknown"})`;
        readySince ??= now();
        if (expectedPluginEntry && !diagnosticCollected && now() - readySince >= 8000) {
          diagnosticCollected = true;
          const configResponse = await fetcher(`${url}/api/config`, {
            headers,
            signal: AbortSignal.timeout(1500),
          });
          if (configResponse.ok) {
            const entries = await configResponse.json();
            const paths = Array.isArray(entries)
              ? entries.map((entry) => entry?.path).filter((path) => typeof path === "string")
              : [];
            diagnostic = `\nIsolated plugin entry: ${expectedPluginEntry}\nConfig sources: ${paths.join(", ") || "(none)"}`;
          }
        }
      }
    } catch (error) {
      // A temporarily unavailable HTTP API is normal during startup; host-side
      // plugin/config errors must not be swallowed by the readiness loop.
      if (/FOA setup failed|authentication failed|Invalid plugin.list response/.test(error.message)) {
        throw error;
      }
      latest = error?.cause?.code ?? error?.message ?? String(error);
    }
    await pause(intervalMs);
  }
  throw Error(`OpenCode 2 did not activate FOA within ${Math.ceil(timeoutMs / 1000)} seconds.\n${latest}${diagnostic}\nServer logs:\n${getLog() || "(no logs)"}`);
}

function buildPackage() {
  // Windows .cmd shims otherwise require shell:true, which triggers DEP0190.
  const command = process.platform === "win32" ? (process.env.ComSpec || "cmd.exe") : "npm";
  const args = process.platform === "win32" ? ["/d", "/s", "/c", "npm run build"] : ["run", "build"];
  const result = spawnSync(command, args, {
    cwd: ROOT,
    stdio: "inherit",
    windowsHide: true,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error(`FOA build failed (${result.status ?? result.signal})`);
}

/** One isolated real-host run: no changes to global settings or existing servers. */
export async function runAutoV2Probe(options = {}, dependencies = {}) {
  const executable = findV2Executable(options);
  const build = dependencies.build ?? buildPackage;
  await build();
  const { runV2Probe } = await import("./probe-opencode-v2.mjs");
  const temp = await mkdtemp(join(tmpdir(), "foa-v2-native-"));
  const configHome = join(temp, "config");
  const workDirectory = join(temp, "project");
  const password = randomBytes(32).toString("hex");
  let child;
  const abort = new AbortController();
  const interrupted = () => abort.abort();
  process.once("SIGINT", interrupted);
  process.once("SIGTERM", interrupted);
  try {
    await mkdir(workDirectory, { recursive: true });
    await createProbeFixture(configHome);
    const expectedPluginEntry = await writeProbePluginEntry(join(configHome, "opencode"));
    const port = await reservePort();
    const url = `http://127.0.0.1:${port}`;
    const env = {
      ...process.env,
      XDG_CONFIG_HOME: configHome,
      XDG_DATA_HOME: join(temp, "data"),
      XDG_CACHE_HOME: join(temp, "cache"),
      XDG_STATE_HOME: join(temp, "state"),
      OPENCODE_CONFIG_DIR: join(configHome, "opencode"),
      OPENCODE_PASSWORD: password,
    };
    // Do not let parent-shell config injection or pure mode override the fixture.
    for (const name of ["OPENCODE_CONFIG", "OPENCODE_CONFIG_CONTENT", "OPENCODE_DISABLE_PROJECT_CONFIG", "OPENCODE_PURE"]) {
      delete env[name];
    }
    let output = "";
    child = (dependencies.spawn ?? spawn)(executable,
      ["--print-logs", "--log-level", "warn", "serve", "--hostname", "127.0.0.1", "--port", String(port)],
      { cwd: workDirectory, env, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
    const collect = (chunk) => { output = (output + chunk.toString()).slice(-12000); };
    child.stdout?.on("data", collect);
    child.stderr?.on("data", collect);
    child.on("error", collect);
    if (!child.pid) throw Error(`OpenCode 2 process could not start: ${executable}`);
    await (dependencies.waitActive ?? awaitActive)(url, password, child, () => output.replaceAll(password, "[redacted]"), abort.signal, { expectedPluginEntry });
    // SIGINT/SIGTERM are intercepted for cleanup, so the probe must also observe them.
    const interruptedProbe = new Promise((_resolve, reject) => {
      const stop = () => reject(Error("Native probe interrupted"));
      if (abort.signal.aborted) stop();
      else abort.signal.addEventListener("abort", stop, { once: true });
    });
    interruptedProbe.catch(() => {});
    const count = await Promise.race([
      (dependencies.probe ?? runV2Probe)(
        { url, reload: options.reload ?? true },
        { password, configHome, prepareReload: markReloadGeneration },
      ),
      interruptedProbe,
    ]);
    console.log(`PASS: isolated OpenCode 2 native probe (${count} Agents)`);
    return count;
  } finally {
    process.off("SIGINT", interrupted);
    process.off("SIGTERM", interrupted);
    if (child) await (dependencies.stop ?? stopV2Server)(child);
    await rm(temp, { recursive: true, force: true, maxRetries: 8, retryDelay: 150 });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  runAutoV2Probe(parseAutoArgs(process.argv.slice(2))).catch((error) => {
    console.error(`FAIL: isolated OpenCode 2 probe: ${error.message}`);
    process.exitCode = 1;
  });
}
