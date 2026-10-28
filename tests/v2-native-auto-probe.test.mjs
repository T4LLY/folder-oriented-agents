import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PassThrough } from "node:stream";
import test from "node:test";
import {
  createProbeFixture, findV2Executable, parseAutoArgs, runAutoV2Probe,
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
      assert.equal(args[0], "serve");
      assert.equal(env.OPENCODE_CONFIG_DIR, join(configDir, "opencode"));
      assert.equal(JSON.parse(env.OPENCODE_CONFIG_CONTENT).plugins[0].package.endsWith("foa_auto_probe_work"), true);
      assert.equal(env.OPENCODE_PASSWORD.length, 64);
      return fakeChild();
    },
    async waitActive(_url, password, _child, _log, signal) {
      assert.equal(password.length, 64);
      assert.equal(signal.aborted, false);
      assert.equal(existsSync(workDir), true);
    },
    async probe(input, { configHome, password }) {
      assert.equal(input.reload, true);
      assert.equal(configHome, configDir);
      assert.equal(password.length, 64);
      const hierarchy = await loadHierarchy(join(configHome, "opencode", "folder-oriented-agents", "presets", "default", "orchestrator"));
      assert.deepEqual(hierarchy.ordered.map(({ id }) => id), ["orchestrator", "foa-probe-child", "foa-probe-grandchild"]);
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
