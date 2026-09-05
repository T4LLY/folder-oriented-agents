import assert from "node:assert/strict";
import test from "node:test";

import { createResourceHooks } from "../dist/opencode/resource-hooks.js";

function chatInput(sessionID, agent = "orchestrator", providerID = "openai", modelID = "model") {
  return {
    sessionID,
    agent,
    model: { id: modelID, providerID },
    provider: {},
    message: {},
  };
}

async function pendingAfterTurn(promise) {
  let settled = false;
  void promise.then(
    () => {
      settled = true;
    },
    () => {
      settled = true;
    },
  );
  await new Promise((resolve) => setImmediate(resolve));
  return !settled;
}

function fixture({ active = true, agents = ["orchestrator", "child"] } = {}) {
  let isActive = active;
  const invariantErrors = [];
  const hooks = createResourceHooks({
    parallel: { default: 1 },
    agentIDs: new Set(agents),
    isActive: () => isActive,
    onInvariantError: async (error) => invariantErrors.push(error.message),
  });
  return {
    hooks,
    invariantErrors,
    setActive(value) {
      isActive = value;
    },
  };
}

test("inactive and non-FOA chat.params calls bypass the limiter", async () => {
  const value = fixture({ active: false });
  await value.hooks["chat.params"](chatInput("inactive"), {});
  value.setActive(true);
  await value.hooks["chat.params"](chatInput("external", "external-agent"), {});

  await value.hooks["chat.params"](chatInput("foa"), {});
  value.hooks["tool.execute.before"]({ tool: "bash", sessionID: "foa", callID: "c" }, { args: {} });
  await value.hooks.dispose();
});

test("tool.execute.before releases inference before nested child inference", async () => {
  const { hooks } = fixture();
  await hooks["chat.params"](chatInput("parent"), {});

  const child = hooks["chat.params"](chatInput("child"), {});
  assert.equal(await pendingAfterTurn(child), true);

  await hooks["tool.execute.before"]({ tool: "task", sessionID: "parent", callID: "task-call" }, { args: {} });
  await child;
  await hooks["tool.execute.before"]({ tool: "bash", sessionID: "child", callID: "child-call" }, { args: {} });
  await hooks.dispose();
});

test("session.idle and defensive session.status idle release permits idempotently", async () => {
  const { hooks } = fixture();
  await hooks["chat.params"](chatInput("first"), {});
  const second = hooks["chat.params"](chatInput("second"), {});

  await hooks.event({ event: { type: "session.idle", properties: { sessionID: "first" } } });
  await second;
  await hooks.event({
    event: { type: "session.status", properties: { sessionID: "first", status: { type: "idle" } } },
  });
  await hooks.event({
    event: { type: "session.status", properties: { sessionID: "second", status: { type: "idle" } } },
  });
  await hooks.dispose();
});

test("session.error cancels held or waiting sessions", async () => {
  const { hooks } = fixture();
  await hooks["chat.params"](chatInput("held"), {});
  const waiting = hooks["chat.params"](chatInput("waiting"), {});

  await hooks.event({ event: { type: "session.error", properties: { sessionID: "waiting", error: undefined } } });
  await assert.rejects(waiting, /canceled/);
  await hooks.event({ event: { type: "session.error", properties: { sessionID: "held", error: undefined } } });
  await hooks.dispose();
});

test("anonymous session.error does not cancel unrelated sessions", async () => {
  const { hooks } = fixture();
  await hooks["chat.params"](chatInput("held"), {});
  const waiting = hooks["chat.params"](chatInput("waiting"), {});
  await hooks.event({ event: { type: "session.error", properties: { error: { name: "UnknownError", data: { message: "Plugin failed to load" } } } } });
  assert.equal(await pendingAfterTurn(waiting), true);
  await hooks.event({ event: { type: "session.error", properties: { sessionID: "held", error: undefined } } });
  await waiting;
  await hooks.dispose();
});

test("session.deleted cancels by deleted Session info id", async () => {
  const { hooks } = fixture();
  await hooks["chat.params"](chatInput("deleted"), {});
  await hooks.event({
    event: { type: "session.deleted", properties: { info: { id: "deleted" } } },
  });
  await hooks.dispose();
});

test("duplicate acquire is reported as an invariant failure and rethrown", async () => {
  const { hooks, invariantErrors } = fixture();
  await hooks["chat.params"](chatInput("dup"), {});
  await assert.rejects(hooks["chat.params"](chatInput("dup"), {}), /duplicate inference permit acquire/);
  assert.equal(invariantErrors.length, 1);
  assert.match(invariantErrors[0], /duplicate inference permit acquire/);
  await hooks["tool.execute.before"]({ tool: "bash", sessionID: "dup", callID: "c" }, { args: {} });
  await hooks.dispose();
});

for (const event of [
  { type: "session.status", properties: { sessionID: "first", status: { type: "retry" } } },
  { type: "session.compacted", properties: { sessionID: "first" } },
]) {
  test(`${event.type} permits same-session re-inference behind existing waiters`, async () => {
    const { hooks, invariantErrors } = fixture();
    await hooks["chat.params"](chatInput("first"), {});
    const second = hooks["chat.params"](chatInput("second"), {});
    await hooks.event({ event });
    const resumed = hooks["chat.params"](chatInput("first"), {});
    assert.equal(await pendingAfterTurn(resumed), true);
    await second;
    await hooks.event({ event: { type: "session.idle", properties: { sessionID: "second" } } });
    await resumed;
    assert.deepEqual(invariantErrors, []);
    await hooks.dispose();
  });
}

test("dispose cancels existing waits and bypasses later calls even if activation stays true", async () => {
  const { hooks, invariantErrors, setActive } = fixture();
  await hooks["chat.params"](chatInput("held"), {});
  const waiting = hooks["chat.params"](chatInput("waiting"), {});
  const canceled = assert.rejects(waiting, /disposed/);
  await hooks.dispose();
  await canceled;
  setActive(true);
  await hooks["chat.params"](chatInput("late"), {});
  await hooks["tool.execute.before"]({ tool: "bash", sessionID: "held", callID: "late" }, { args: {} });
  await hooks.event({ event: { type: "session.idle", properties: { sessionID: "held" } } });
  await hooks.dispose();
  assert.deepEqual(invariantErrors, []);
});

test("unrelated events do not release a held permit", async () => {
  const { hooks } = fixture();
  await hooks["chat.params"](chatInput("first"), {});
  const second = hooks["chat.params"](chatInput("second"), {});

  await hooks.event({ event: { type: "file.edited", properties: { file: "x" } } });
  assert.equal(await pendingAfterTurn(second), true);
  await hooks.event({ event: { type: "session.idle", properties: { sessionID: "first" } } });
  await second;
  await hooks.event({ event: { type: "session.idle", properties: { sessionID: "second" } } });
  await hooks.dispose();
});
