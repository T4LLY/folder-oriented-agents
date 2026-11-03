import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

import { parsePluginOptions } from "../dist/config/options.js";
import { getPresetPaths } from "../dist/config/preset.js";
import { compileHierarchyPrompts } from "../dist/hierarchy/compiler.js";
import { loadHierarchy } from "../dist/hierarchy/loader.js";
import { planHierarchyAgents } from "../dist/hierarchy/agent-plan.js";
import { auditV2Activation } from "../dist/opencode/v2-activation-audit.js";

const usage = "Usage: npm run probe:opencode-v2 -- [--url http://127.0.0.1:4096] [--preset NAME] [--reload]";

class ReloadPendingError extends Error {}

/** A successful reload response does not guarantee that the new plugin generation is ready. */
async function waitForReload(check, {
  timeoutMs = 15000,
  intervalMs = 250,
  now = Date.now,
  pause = sleep,
} = {}) {
  const deadline = now() + timeoutMs;
  for (;;) {
    let pending;
    try {
      return await check();
    } catch (error) {
      if (!(error instanceof ReloadPendingError)) throw error;
      pending = error;
    }
    const remaining = deadline - now();
    if (remaining <= 0) {
      throw new Error(`OpenCode 2 reload did not restore FOA within ${timeoutMs}ms. Last plugin state: ${pending.message}. Initial Agent registration passed; check OpenCode 2 plugin-reload logs.`, { cause: pending });
    }
    await pause(Math.min(intervalMs, remaining));
  }
}

export function parseProbeArgs(args) {
  const input = { url: "http://127.0.0.1:4096", reload: false };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--reload") input.reload = true;
    else if (arg === "--url" || arg === "--preset") {
      if (!args[i + 1] || args[i + 1].startsWith("--")) throw Error(`${arg} requires a value`);
      input[arg === "--url" ? "url" : "preset"] = args[++i];
    } else throw Error(`Unknown argument: ${arg}\n${usage}`);
  }
  const url = new URL(input.url);
  if (url.protocol !== "http:" && url.protocol !== "https:") throw Error("--url must be HTTP(S)");
  if (url.username || url.password || url.search || url.hash || url.pathname !== "/") {
    throw Error("--url must be a server origin without credentials or a path");
  }
  return input;
}

/** Read the live OpenCode 2 API, not OVA's in-process test fakes. */
export async function runV2Probe(input, { fetcher = fetch, log = console.log, password = process.env.OPENCODE_PASSWORD, configHome, reloadWait, prepareReload } = {}) {
  const options = parsePluginOptions(input.preset === undefined ? undefined : { preset: input.preset });
  const orchestratorRoot = getPresetPaths(options.preset, configHome === undefined ? process.env : { ...process.env, XDG_CONFIG_HOME: configHome }).orchestratorRoot;
  const compilePlans = async () => planHierarchyAgents(compileHierarchyPrompts(await loadHierarchy(orchestratorRoot)));
  let plans = await compilePlans();
  const origin = new URL(input.url);
  const headers = { accept: "application/json" };
  // Use OpenCode's existing password mechanism; never take secrets on the command line.
  if (password) {
    headers.authorization = `Basic ${Buffer.from(`opencode:${password}`).toString("base64")}`;
  }
  const request = async (path, init = {}) => {
    const url = new URL(path, origin);
    const method = init.method ?? "GET";
    let response;
    try {
      response = await fetcher(url, {
        ...init,
        headers,
        signal: AbortSignal.timeout(15000),
      });
    } catch (error) {
      const reason = error?.cause?.code ?? error?.cause?.message ?? error?.message ?? String(error);
      const hint = ["127.0.0.1", "localhost"].includes(origin.hostname)
        ? `Start OpenCode 2 in another terminal: opencode2 serve --hostname 127.0.0.1 --port ${origin.port || (origin.protocol === "https:" ? "443" : "80")}; or specify its actual address with --url.`
        : "Check that the OpenCode 2 server is reachable at the supplied --url.";
      throw Object.assign(new Error(`${method} ${url.href}: connection failed (${reason}). ${hint}`, { cause: error }), { transient: true });
    }
    if (!response.ok) {
      const auth = [401, 403].includes(response.status)
        ? "; set OPENCODE_PASSWORD to the server password in the probe terminal"
        : "";
      // Server errors can be transient while a reload rebuilds the instance; auth/client errors are not.
      throw Object.assign(Error(`${method} ${url.href}: HTTP ${response.status}${auth}`), { transient: response.status >= 500 });
    }
    return response;
  };
  const inspect = async (stage, duringReload = false) => {
    // During reload the API itself may briefly be unavailable; retry only transient failures.
    const read = async (path) => {
      try {
        return await (await request(path)).json();
      } catch (error) {
        if (duringReload && error?.transient === true) throw new ReloadPendingError(error.message, { cause: error });
        throw error;
      }
    };
    const plugins = await read("/api/plugin");
    if (!Array.isArray(plugins?.data)) throw Error("Invalid native plugin.list envelope");
    const foa = plugins.data.find((entry) => entry?.id === "folder-oriented-agents");
    if (!foa) {
      const location = plugins.location?.directory ?? "(not provided by host)";
      const registered = plugins.data.map((entry) => `${entry.id} (${entry.state?.status ?? "unknown"})`).join(", ") || "(none)";
      if (duringReload) throw new ReloadPendingError(`FOA absent (API location: ${location}; registered plugins: ${registered})`);
      const packageDirectory = resolve(process.cwd()).replaceAll("\\", "/");
      throw Error([
        "FOA plugin is not active: not registered",
        `API location: ${location}`,
        `Registered plugins: ${registered}`,
        "Running this probe from the FOA repository does not install or activate the plugin in OpenCode 2.",
        `Configure the server's applicable opencode.jsonc with: "plugins": [{ "package": ${JSON.stringify(packageDirectory)} }]`,
        "Build FOA with npm run build, restart/reload the OpenCode 2 server, then rerun the probe.",
      ].join("\n"));
    }
    if (foa.state?.status !== "active") {
      if (duringReload && foa.state?.status !== "failed") {
        throw new ReloadPendingError(`FOA status: ${foa.state?.status ?? "unknown"}`);
      }
      throw Error(`FOA plugin is not active: ${foa.state?.error ?? foa.state?.status ?? "unknown state"}`);
    }
    const result = await read("/api/agent");
    try {
      await auditV2Activation({ agent: { list: async () => result } }, plans);
    } catch (error) {
      // The previous generation (or a partially rebuilt registry) can still be
      // visible after the reload response; only a persistent mismatch fails.
      if (duringReload && error?.name === "FolderOrientedAgentsError") {
        throw new ReloadPendingError(`Agent registry not yet rebuilt: ${error.message}`, { cause: error });
      }
      throw error;
    }
    log(`PASS: ${stage} - ${plans.length} FOA agents, prompts, settings and ordered permissions`);
  };
  await inspect("native agent.list");
  if (input.reload) {
    if (prepareReload === undefined) {
      log("NOTE: without a fixture change, a reload PASS cannot be distinguished from the pre-reload plugin generation");
    } else {
      // Change the source so only a newly set-up generation can match the plans.
      await prepareReload(orchestratorRoot);
      plans = await compilePlans();
    }
    await request("/api/location/reload", { method: "POST" });
    await waitForReload(() => inspect("native reload -> agent.list", true), reloadWait);
  }
  return plans.length;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  runV2Probe(parseProbeArgs(process.argv.slice(2))).catch((error) => {
    console.error(`FAIL: OpenCode 2 native probe: ${error.message}`);
    process.exitCode = 1;
  });
}
