import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { existsSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { PassThrough } from "node:stream";
import test from "node:test";
import {
  awaitActive, createProbeFixture, findV2Executable, parseAutoArgs, runAutoV2Probe, stopV2Server,
} from "../scripts/probe-opencode-v2-auto.mjs";
import { loadHierarchy } from "../dist/hierarchy/loader.js";

function fakeChild() {
  const child = new EventEmitter();
  child.stdout = new PassThrough();
  child.stderr = new PassThrough();
  child.pid = 12345;
  child.exitCode = null;
  child.signalCode = null;
  return child;
}

test("isolated probe CLI defaults to reload and accepts an explicit real executable", () => {
  assert.deepEqual(parseAutoArgs([]), { reload: true });
  assert.deepEqual(parseAutoArgs(["--no-reload"]), { reload: false });
  assert.throws(() => parseAutoArgs(["--executable"]), /requires/);
  assert.throws(() => parseAutoArgs(["--url", "http:\/\/127.0.0.1"]), /Unknown/);
  assert.throws(() => findV2Executable({ executable: "fake.cmd" }), /wrapper/);
});

test("Windows probe resolves opencode.exe from PATH without using the retired command", () => {
  const binary = String.raw`C:\OpenCode 2\opencode.exe`;
  const seen = [];
  assert.equal(findV2Executable({}, {
    platform: "win32", env: { Path: String.raw`relative;"C:\OpenCode 2";C:\Other` },
    isExecutable(file) { seen.push(file); return file === binary; },
  }), binary);
  assert.deepEqual(seen, [binary]);
});

test("Windows probe bypasses npm wrappers and resolves the actual package executable", () => {
  const binary = String.raw`C:\npm\node_modules\@opencode\cli\bin\opencode.exe`;
  assert.equal(findV2Executable({}, {
    platform: "win32", env: { PATH: String.raw`C:\npm` },
    isExecutable: (file) => file === binary,
  }), binary);
});

test("Windows probe supports the renamed local installation and explicit override", () => {
  const binary = String.raw`C:\Local\opencode\node_modules\@opencode\cli\bin\opencode.exe`;
  const env = { LOCALAPPDATA: String.raw`C:\Local`, PATH: "" };
  assert.equal(findV2Executable({}, {
    platform: "win32", env, isExecutable: (file) => file === binary,
  }), binary);
  const explicit = String.raw`D:\Custom\opencode.exe`;
  assert.equal(findV2Executable({ executable: explicit }, {
    platform: "win32", env, isExecutable: (file) => file === explicit,
  }), explicit);
});

test("probe never falls back to a command wrapper or a relative PATH entry", () => {
  const seen = [];
  assert.throws(() => findV2Executable({}, {
    platform: "win32", env: { PATH: String.raw`.;relative;C:\npm` },
    isExecutable(file) { seen.push(file); return false; },
  }), /not found on PATH/);
  assert.equal(seen.length, 2);
  assert.ok(seen.every((file) => file.endsWith("opencode.exe")));
});

test("POSIX probe resolves the new command to an absolute path", () => {
  assert.equal(findV2Executable({}, {
    platform: "linux", env: { PATH: ".:relative:/usr/local/bin:/usr/bin" },
    isExecutable: (file) => file === "/usr/bin/opencode",
  }), "/usr/bin/opencode");
});

test("isolated probe creates a three-level hierarchy and removes everything on success", async () => {
  let workDir;
  let configDir;
  let stopped = false;
  let sawBuild = false;
  const count = await runAutoV2Probe({ executable: process.execPath }, {
    async build() { sawBuild = true; },
    spawn(_binary, args, { cwd, env }) {
      workDir = cwd;
      configDir = env.XDG_CONFIG_HOME;
      assert.deepEqual(args.slice(0, 4), ["--print-logs", "--log-level", "warn", "serve"]);
      assert.equal(env.OPENCODE_CONFIG_DIR, join(configDir, "opencode"));
      const pluginEntry = readFileSync(join(configDir, "opencode", "plugins", "folder-oriented-agents.js"), "utf8");
      const uri = pathToFileURL(join(resolve(import.meta.dirname, ".."), "dist", "index.js")).href;
      assert.equal(pluginEntry, `export { default } from ${JSON.stringify(uri)};\n`);
      assert.equal(existsSync(join(workDir, "opencode.jsonc")), false);
      assert.equal(env.OPENCODE_CONFIG_CONTENT, undefined);
      assert.equal(env.OPENCODE_PASSWORD.length, 64);
      return fakeChild();
    },
    async waitActive(_url, password, _child, _log, signal, { expectedPluginEntry }) {
      assert.equal(expectedPluginEntry, join(configDir, "opencode", "plugins", "folder-oriented-agents.js"));
      assert.equal(password.length, 64);
      assert.equal(signal.aborted, false);
      assert.equal(existsSync(workDir), true);
    },
    async probe(input, { configHome, password, prepareReload }) {
      assert.equal(input.reload, true);
      assert.equal(configHome, configDir);
      assert.equal(password.length, 64);
      const root = join(configHome, "opencode", "folder-oriented-agents", "presets", "default", "orchestrator");
      const hierarchy = await loadHierarchy(root);
      assert.deepEqual(hierarchy.ordered.map(({ id }) => id), ["orchestrator", "foa-probe-child", "foa-probe-grandchild"]);
      // The reload marker must change the root prompt so a stale generation cannot pass.
      await prepareReload(root);
      assert.notEqual((await loadHierarchy(root)).root.agentPrompt, hierarchy.root.agentPrompt);
      return hierarchy.ordered.length;
    },
    async stop() { stopped = true; },
  });
  assert.equal(count, 3);
  assert.equal(sawBuild, true);
  assert.equal(stopped, true);
  assert.equal(existsSync(workDir), false);
  assert.equal(existsSync(configDir), false);
});

test("isolated probe cleans up if host verification fails", async () => {
  let workDir;
  let stopped = false;
  await assert.rejects(runAutoV2Probe({ executable: process.execPath }, {
    async build() {},
    spawn(_binary, _args, { cwd }) { workDir = cwd; return fakeChild(); },
    async waitActive() {},
    async probe() { throw Error("bad registry"); },
    async stop() { stopped = true; },
  }), /bad registry/);
  assert.equal(stopped, true);
  assert.equal(existsSync(workDir), false);
});


test("native startup reports discovered plugin entry and config sources on timeout", async () => {
  const child = fakeChild();
  let elapsed = 0;
  const pluginEntry = join(tmpdir(), "isolated-config", "opencode", "plugins", "folder-oriented-agents.js");
  await assert.rejects(awaitActive("http://127.0.0.1:9999", "test-password", child, () => "host stderr", new AbortController().signal, {
    expectedPluginEntry: pluginEntry,
    now: () => elapsed,
    pause: async (duration) => { elapsed += duration; },
    intervalMs: 1000,
    timeoutMs: 11000,
    fetcher: async (url) => url.endsWith("/api/config")
      ? Response.json([{ type: "document", path: join(tmpdir(), "other", "opencode.jsonc") }])
      : Response.json({ location: { directory: join(tmpdir(), "isolated-project") }, data: [{ id: "opencode.agent", state: { status: "active" } }] }),
  }), (err) => {
    assert.match(err.message, /Isolated plugin entry: .*folder-oriented-agents\.js/);
    assert.match(err.message, /Config sources: .*opencode\.jsonc/);
    return true;
  });
  assert.equal(elapsed, 11000);
});

test("native startup reports plugin setup failure rather than 45-second timeout", async () => {
  const child = fakeChild();
  await assert.rejects(awaitActive("http://127.0.0.1:9999", "test-password", child, () => "host stderr", new AbortController().signal, {
    fetcher: async () => Response.json({ data: [{ id: "folder-oriented-agents", state: { status: "failed", error: "missing preset" } }] }),
  }), /FOA setup failed:.*missing preset/);
});

test("native startup succeeds when active FOA appears in plugin registry", async () => {
  const child = fakeChild();
  await awaitActive("http://127.0.0.1:9999", "test-password", child, () => "", new AbortController().signal, {
    fetcher: async () => Response.json({ data: [{ id: "folder-oriented-agents", state: { status: "active" } }] }),
  });
});

test("isolated probe stops and cleans up when interrupted during host verification", async () => {
  let configDir;
  let stopped = false;
  await assert.rejects(runAutoV2Probe({ executable: process.execPath }, {
    async build() {},
    spawn(_binary, _args, { env }) { configDir = env.XDG_CONFIG_HOME; return fakeChild(); },
    async waitActive() {},
    probe() {
      // Simulate Ctrl+C while the probe is waiting on the host; it must not have to finish.
      setImmediate(() => process.emit("SIGINT"));
      return new Promise(() => {});
    },
    async stop() { stopped = true; },
  }), /Native probe interrupted/);
  assert.equal(stopped, true);
  assert.equal(existsSync(configDir), false);
});


test("shutdown waits for forced process exit and removes timeout listeners", async () => {
  const child = fakeChild();
  const signals = [];
  child.kill = (signal) => {
    signals.push(signal);
    if (signal === "SIGKILL") setImmediate(() => {
      child.signalCode = signal;
      child.emit("exit", null, signal);
    });
    return true;
  };
  await stopV2Server(child, { platform: "linux", timeoutMs: 20 });
  assert.deepEqual(signals, ["SIGTERM", "SIGKILL"]);
  assert.equal(child.signalCode, "SIGKILL");
  assert.equal(child.listenerCount("exit"), 0);
});

test("shutdown reports a process that never exits after either signal", async () => {
  const child = fakeChild();
  child.kill = () => false;
  await assert.rejects(stopV2Server(child, { platform: "linux", timeoutMs: 10 }), /did not exit/);
  assert.equal(child.listenerCount("exit"), 0);
});

test("shutdown registers the exit listener before Windows taskkill", async () => {
  const child = fakeChild();
  child.kill = () => assert.fail("forced fallback must not run");
  await stopV2Server(child, { platform: "win32", timeoutMs: 20, killTree(command, args) {
    assert.equal(command, "taskkill");
    assert.deepEqual(args, ["/PID", String(child.pid), "/T", "/F"]);
    assert.equal(child.listenerCount("exit"), 1);
    child.exitCode = 0;
    child.emit("exit", 0, null);
    return { status: 0 };
  } });
  assert.equal(child.listenerCount("exit"), 0);
});

test("failed Windows tree shutdown falls back and reports incomplete tree verification", async () => {
  const child = fakeChild();
  child.kill = (signal) => {
    child.signalCode = signal;
    child.emit("exit", null, signal);
    return true;
  };
  await assert.rejects(stopV2Server(child, { platform: "win32", timeoutMs: 10,
    killTree: () => ({ status: 1 }),
  }), /process-tree termination could not be verified/);
  assert.equal(child.signalCode, "SIGKILL");
  assert.equal(child.listenerCount("exit"), 0);
});

test("isolated probe removes fixture even when shutdown fails and preserves original error", async () => {
  for (const failProbe of [false, true]) {
    let workDir;
    const original = Error("bad registry");
    const shutdown = Error("stop failed");
    const sigint = process.listenerCount("SIGINT");
    const sigterm = process.listenerCount("SIGTERM");
    await assert.rejects(runAutoV2Probe({ executable: process.execPath }, {
      async build() {},
      spawn(_binary, _args, { cwd }) { workDir = cwd; return fakeChild(); },
      async waitActive() {},
      async probe() { if (failProbe) throw original; return 3; },
      async stop() { throw shutdown; },
    }), (error) => {
      assert.ok(error instanceof AggregateError);
      assert.match(error.message, /Server shutdown failed: stop failed/);
      assert.equal(error.errors.at(-1).cause, shutdown);
      if (failProbe) {
        assert.match(error.message, /bad registry/);
        assert.equal(error.cause, original);
        assert.equal(error.errors[0], original);
      }
      return true;
    });
    assert.equal(existsSync(workDir), false);
    assert.equal(process.listenerCount("SIGINT"), sigint);
    assert.equal(process.listenerCount("SIGTERM"), sigterm);
  }
});
