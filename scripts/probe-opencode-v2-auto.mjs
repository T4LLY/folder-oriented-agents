import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { accessSync, constants, statSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { extname, join, posix, resolve, win32 } from "node:path";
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

function isExecutableFile(file, platform) {
  try {
    if (!statSync(file).isFile()) return false;
    if (platform !== "win32") accessSync(file, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

export function findV2Executable(options, {
  platform = process.platform, env = process.env, isExecutable = isExecutableFile,
} = {}) {
  const windows = platform === "win32";
  const path = windows ? win32 : posix;
  if (options.executable) {
    if ([".cmd", ".bat", ".ps1"].includes(extname(options.executable).toLowerCase())) {
      throw Error("Use the actual OpenCode 2 executable, not a command wrapper that can override XDG_CONFIG_HOME");
    }
    if (!isExecutable(options.executable, platform)) {
      throw Error(`OpenCode 2 executable not found or not executable: ${options.executable}. Supply --executable with the actual binary path.`);
    }
    return options.executable;
  }
  // Resolve to an absolute executable before switching to the isolated project cwd.
  // Do not run shell wrappers: they can reset the isolated configuration paths.
  const pathValue = windows
    ? Object.entries(env).find(([key]) => key.toLowerCase() === "path")?.[1]
    : env.PATH;
  for (const entry of (pathValue ?? "").split(path.delimiter)) {
    const directory = windows ? entry.replace(/^"(.*)"$/, "$1") : entry;
    if (!path.isAbsolute(directory)) continue;
    const candidates = windows
      ? [path.join(directory, "opencode.exe"),
         path.join(directory, "node_modules", "@opencode", "cli", "bin", "opencode.exe")]
      : [path.join(directory, "opencode")];
    for (const candidate of candidates) {
      if (isExecutable(candidate, platform)) return candidate;
    }
  }
  // A standalone npm installation may expose only a command wrapper on PATH.
  const localAppData = Object.entries(env).find(([key]) => key.toLowerCase() === "localappdata")?.[1];
  if (windows && localAppData && path.isAbsolute(localAppData)) {
    const candidate = path.join(localAppData, "opencode", "node_modules", "@opencode", "cli", "bin", "opencode.exe");
    if (isExecutable(candidate, platform)) return candidate;
  }
  throw Error("OpenCode 2 executable not found on PATH. Supply --executable with the actual opencode binary path (not a .cmd, .bat or .ps1 wrapper).");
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

function hasExited(child) {
  return child.exitCode !== null || child.signalCode !== null;
}

// Subscribe before signalling, cancel the timeout/listener on every outcome.
async function signalAndWait(child, send, timeoutMs) {
  if (hasExited(child)) return true;
  let timer;
  let onExit;
  const exited = new Promise((done) => {
    onExit = () => done(true);
    child.once("exit", onExit);
    timer = setTimeout(() => done(false), timeoutMs);
  });
  try {
    send();
    return hasExited(child) || await exited || hasExited(child);
  } finally {
    clearTimeout(timer);
    child.off("exit", onExit);
  }
}

export async function stopV2Server(child, {
  platform = process.platform, timeoutMs = 3000, killTree = spawnSync,
} = {}) {
  if (hasExited(child) || !child.pid) return;
  let treeFailure;
  if (await signalAndWait(child, () => {
    if (platform === "win32") {
      const result = killTree("taskkill", ["/PID", String(child.pid), "/T", "/F"], {
        stdio: "ignore", windowsHide: true, timeout: timeoutMs,
      });
      if (result.error || result.status !== 0) {
        treeFailure = result.error ?? Error(`taskkill failed (${result.status ?? result.signal})`);
      }
    } else child.kill("SIGTERM");
  }, timeoutMs)) return;
  if (!await signalAndWait(child, () => child.kill("SIGKILL"), timeoutMs)) {
    throw Error(`OpenCode 2 process ${child.pid} did not exit after forced termination`, { cause: treeFailure });
  }
  if (treeFailure) {
    throw Error(`OpenCode 2 exited but Windows process-tree termination could not be verified: ${treeFailure.message}`, { cause: treeFailure });
  }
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
  process.on("SIGINT", interrupted);
  process.on("SIGTERM", interrupted);
  let count;
  let probeFailed = false;
  let probeError;
  let stopListening;
  const cleanupErrors = [];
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
      else {
        abort.signal.addEventListener("abort", stop, { once: true });
        stopListening = () => abort.signal.removeEventListener("abort", stop);
      }
    });
    interruptedProbe.catch(() => {});
    count = await Promise.race([
      (dependencies.probe ?? runV2Probe)(
        { url, reload: options.reload ?? true },
        { password, configHome, prepareReload: markReloadGeneration },
      ),
      interruptedProbe,
    ]);
  } catch (error) {
    probeFailed = true;
    probeError = error;
  } finally {
    stopListening?.();
    try {
      if (child) await (dependencies.stop ?? stopV2Server)(child);
    } catch (error) {
      cleanupErrors.push(Error(`Server shutdown failed: ${error?.message ?? String(error)}`, { cause: error }));
    }
    try {
      await rm(temp, { recursive: true, force: true, maxRetries: 8, retryDelay: 150 });
    } catch (error) {
      cleanupErrors.push(Error(`Fixture cleanup failed: ${temp}: ${error?.message ?? String(error)}`, { cause: error }));
    } finally {
      process.off("SIGINT", interrupted);
      process.off("SIGTERM", interrupted);
    }
  }
  if (!probeFailed && abort.signal.aborted) {
    probeFailed = true;
    probeError = Error("Native probe interrupted");
  }
  if (cleanupErrors.length) {
    const errors = probeFailed ? [probeError, ...cleanupErrors] : cleanupErrors;
    throw new AggregateError(errors, errors.map((error) => error?.message ?? String(error)).join("; "),
      probeFailed ? { cause: probeError } : undefined);
  }
  if (probeFailed) throw probeError;
  console.log(`PASS: isolated OpenCode 2 native probe (${count} Agents)`);
  return count;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  runAutoV2Probe(parseAutoArgs(process.argv.slice(2))).catch((error) => {
    console.error(`FAIL: isolated OpenCode 2 probe: ${error.message}`);
    process.exitCode = 1;
  });
}
