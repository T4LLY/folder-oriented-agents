import assert from "node:assert/strict";
import { join, resolve } from "node:path";
import test from "node:test";

import { parsePluginOptions, parsePreset } from "../dist/config/options.js";
import {
  getPresetPaths,
  resolveOpenCodeConfigPath,
  resolvePresetPaths,
} from "../dist/config/preset.js";

function expectInvalidOptions(options, pattern) {
  assert.throws(() => parsePluginOptions(options), pattern);
}

test("defaults to the default preset and no parallel policy", () => {
  assert.deepEqual(parsePluginOptions(undefined), { preset: "default" });
});

test("accepts preset and strict parallel policy", () => {
  assert.deepEqual(
    parsePluginOptions({
      preset: "studio",
      parallel: {
        default: 8,
        providers: {
          openai: {
            default: 6,
            models: {
              "gpt-5.6-sol": 4,
            },
          },
          zai: {
            models: {
              "glm-5.3": 10,
            },
          },
        },
      },
    }),
    {
      preset: "studio",
      parallel: {
        default: 8,
        providers: {
          openai: {
            default: 6,
            models: {
              "gpt-5.6-sol": 4,
            },
          },
          zai: {
            models: {
              "glm-5.3": 10,
            },
          },
        },
      },
    },
  );
});

test("rejects unknown top-level plugin options", () => {
  for (const key of ["configDir", "databasePath", "scheduler", "writeConflictGuard", "unknown"]) {
    expectInvalidOptions({ [key]: true }, /unknown field/);
  }
});

test("rejects preset traversal and non-direct-child names", () => {
  for (const value of ["", ".", "..", "a/b", "a\\b", "bad\0name"]) {
    assert.throws(() => parsePreset(value), /preset/);
  }
});

test("preserves special provider and model keys as ordinary data", () => {
  const options = parsePluginOptions(
    JSON.parse('{"parallel":{"default":2,"providers":{"__proto__":{"models":{"__proto__":1}}}}}'),
  );

  assert.equal(Object.hasOwn(options.parallel.providers, "__proto__"), true);
  assert.equal(Object.hasOwn(options.parallel.providers.__proto__.models, "__proto__"), true);
  assert.equal(options.parallel.providers.__proto__.models.__proto__, 1);
});

test("rejects malformed parallel policy", () => {
  expectInvalidOptions({ parallel: {} }, /parallel\.default is required/);
  expectInvalidOptions({ parallel: { default: 0 } }, /positive safe integer/);
  expectInvalidOptions({ parallel: { default: 1.5 } }, /positive safe integer/);
  expectInvalidOptions({ parallel: { default: 1, extra: true } }, /unknown field/);
  expectInvalidOptions({ parallel: { default: 1, providers: { "": {} } } }, /must be non-empty/);
  expectInvalidOptions(
    { parallel: { default: 1, providers: { openai: { extra: true } } } },
    /unknown field/,
  );
  expectInvalidOptions(
    { parallel: { default: 1, providers: { openai: { default: 0 } } } },
    /positive safe integer/,
  );
  expectInvalidOptions(
    { parallel: { default: 1, providers: { openai: { models: { "": 1 } } } } },
    /must be non-empty/,
  );
  expectInvalidOptions(
    { parallel: { default: 1, providers: { openai: { models: { model: 0 } } } } },
    /positive safe integer/,
  );
});

test("derives all FOA paths only from the OpenCode config path", () => {
  const openCodeConfig = resolve("tmp", "opencode-config");
  const paths = resolvePresetPaths(openCodeConfig, "studio");

  assert.deepEqual(paths, {
    openCodeConfig,
    foaConfigRoot: resolve(openCodeConfig, "folder-oriented-agents"),
    presetsRoot: resolve(openCodeConfig, "folder-oriented-agents", "presets"),
    presetRoot: resolve(openCodeConfig, "folder-oriented-agents", "presets", "studio"),
    orchestratorRoot: join(
      resolve(openCodeConfig, "folder-oriented-agents", "presets", "studio"),
      "orchestrator",
    ),
  });
});

test("mirrors OpenCode Global.Path.config from XDG_CONFIG_HOME without SDK calls", () => {
  const environment = {
    XDG_CONFIG_HOME: resolve("tmp", "xdg-config"),
    OPENCODE_CONFIG_DIR: resolve("tmp", "custom-config"),
  };
  const expected = resolve(environment.XDG_CONFIG_HOME, "opencode");

  assert.equal(resolveOpenCodeConfigPath(environment, resolve("tmp", "home")), expected);
  assert.equal(getPresetPaths("default", environment, resolve("tmp", "home")).openCodeConfig, expected);
});

test("falls back exactly to home/.config/opencode when XDG_CONFIG_HOME is absent or empty", () => {
  const home = resolve("tmp", "home");
  const expected = resolve(home, ".config", "opencode");

  assert.equal(resolveOpenCodeConfigPath({}, home), expected);
  assert.equal(resolveOpenCodeConfigPath({ XDG_CONFIG_HOME: "" }, home), expected);
});

test("OPENCODE_CONFIG_DIR does not replace OpenCode Global.Path.config", () => {
  const home = resolve("tmp", "home");
  const environment = { OPENCODE_CONFIG_DIR: resolve("tmp", "custom-config") };

  assert.equal(resolveOpenCodeConfigPath(environment, home), resolve(home, ".config", "opencode"));
});

test("fails when neither XDG config home nor a home directory is available", () => {
  assert.throws(() => resolveOpenCodeConfigPath({}, ""), /cannot be resolved/);
});

test(
  "preserves an absolute Windows config drive",
  { skip: process.platform !== "win32" },
  () => {
    const paths = resolvePresetPaths("E:\\reported\\config", "default");
    assert.equal(
      paths.presetRoot,
      "E:\\reported\\config\\folder-oriented-agents\\presets\\default",
    );
  },
);
