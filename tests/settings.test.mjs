import assert from "node:assert/strict";
import test from "node:test";

import { parseAgentSettings } from "../dist/config/settings.js";

function expectInvalid(value, pattern) {
  assert.throws(() => parseAgentSettings(value), pattern);
}

test("accepts the hook-safe OpenCode settings envelope", () => {
  const settings = parseAgentSettings({
    model: "openai/gpt-5.6-sol",
    variant: "high",
    temperature: 0.2,
    top_p: 0.9,
    mode: "all",
    hidden: false,
    color: "#A1b2C3",
    steps: 12,
    options: {
      reasoning: { effort: "high" },
    },
    permission: {
      edit: "deny",
      bash: {
        "*": "ask",
        "git status": "allow",
      },
      question: "allow",
    },
  });

  assert.equal(settings.model, "openai/gpt-5.6-sol");
  assert.equal(settings.mode, "all");
  assert.equal(settings.color, "#A1b2C3");
  assert.equal(Object.isFrozen(settings), true);
  assert.equal(Object.isFrozen(settings.options), true);
  assert.equal(Object.isFrozen(settings.options.reasoning), true);
  assert.equal(Object.isFrozen(settings.permission), true);
  assert.equal(Object.isFrozen(settings.permission.bash), true);
});

test("accepts empty settings and action-form permission", () => {
  assert.deepEqual(parseAgentSettings({}), {});
  assert.deepEqual(parseAgentSettings({ permission: "deny" }), { permission: "deny" });
});

test("accepts only contract-supported OpenCode color forms", () => {
  for (const color of ["primary", "secondary", "accent", "success", "warning", "error", "info", "#00ffaa"]) {
    assert.equal(parseAgentSettings({ color }).color, color);
  }

  for (const color of ["red", "#fff", "#GG0000", 1]) {
    expectInvalid({ color }, /color/);
  }
});

test("rejects reserved, deprecated, legacy, and unknown top-level fields", () => {
  for (const key of [
    "prompt",
    "description",
    "name",
    "disable",
    "tools",
    "maxSteps",
    "skills",
    "mcps",
    "futureField",
  ]) {
    expectInvalid({ [key]: true }, /unknown or forbidden field/);
  }
});

test("rejects permission.task and permission.subagent because topology owns them", () => {
  expectInvalid({ permission: { task: "allow" } }, /permission\.task/);
  expectInvalid({ permission: { task: { explorer: "allow" } } }, /permission\.task/);
  expectInvalid({ permission: { subagent: "allow" } }, /permission\.subagent/);
  expectInvalid({ permission: { subagent: { tracer: "allow" } } }, /permission\.subagent/);
});

test("validates OpenCode permission action and granular rule shapes", () => {
  expectInvalid({ permission: "sometimes" }, /allow\/ask\/deny/);
  expectInvalid({ permission: { bash: { "*": "sometimes" } } }, /permission\.bash/);
  expectInvalid({ permission: { question: { "*": "allow" } } }, /permission\.question/);
  expectInvalid({ permission: [] }, /allow\/ask\/deny/);
});

test("validates known scalar fields without provider semantic checks", () => {
  for (const value of ["", "   ", 1]) expectInvalid({ model: value }, /model/);
  for (const value of ["", "   ", false]) expectInvalid({ variant: value }, /variant/);
  for (const value of [Number.NaN, Number.POSITIVE_INFINITY, "0.2"]) {
    expectInvalid({ temperature: value }, /temperature/);
    expectInvalid({ top_p: value }, /top_p/);
  }
  for (const value of ["build", true, 1]) expectInvalid({ mode: value }, /mode/);
  for (const value of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1]) expectInvalid({ steps: value }, /steps/);
  for (const value of [[], null, "provider-option"]) expectInvalid({ options: value }, /options/);

  assert.equal(parseAgentSettings({ model: "provider/not-verified" }).model, "provider/not-verified");
});
