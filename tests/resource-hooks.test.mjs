import assert from "node:assert/strict";
import test from "node:test";

import { createResourceBindings } from "../dist/opencode/resource-hooks.js";

function modelRequest(sessionID, agent = "orchestrator", providerID = "openai", modelID = "model") {
  return { sessionID, agent, providerID, modelID };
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
  const bindings = createResourceBindings({
    parallel: { default: 1 },
    agentIDs: new Set(agents),
    isActive: () => isActive,
    onInvariantError: async (error) => invariantErrors.push(error.message),
  });
  return {
    bindings,
    invariantErrors,
    setActive(value) {
      isActive = value;
    },
  };
}

test("inactive and non-FOA model requests bypass the limiter", async () => {
  const value = fixture({ active: false });
  await value.bindings.modelRequestGate(modelRequest("inactive"));
  value.setActive(true);
  await value.bindings.modelRequestGate(modelRequest("external", "external-agent"));

  await value.bindings.modelRequestGate(modelRequest("foa"));
  await value.bindings.toolBeforeExecution({ sessionID: "foa" });
  await value.bindings.lifecycleCleanup();
});

test("tool-before-execution releases inference before nested child inference", async () => {
  const { bindings } = fixture();
  await bindings.modelRequestGate(modelRequest("parent"));

  const child = bindings.modelRequestGate(modelRequest("child"));
  assert.equal(await pendingAfterTurn(child), true);

  await bindings.toolBeforeExecution({ sessionID: "parent" });
  await child;
  await bindings.toolBeforeExecution({ sessionID: "child" });
  await bindings.lifecycleCleanup();
});

test("session.idle and defensive session.status idle release permits idempotently", async () => {
  const { bindings } = fixture();
  await bindings.modelRequestGate(modelRequest("first"));
  const second = bindings.modelRequestGate(modelRequest("second"));

  await bindings.hostEventDelivery({ type: "session.idle", properties: { sessionID: "first" } });
  await second;
  await bindings.hostEventDelivery({
    type: "session.status",
    properties: { sessionID: "first", status: { type: "idle" } },
  });
  await bindings.hostEventDelivery({
    type: "session.status",
    properties: { sessionID: "second", status: { type: "idle" } },
  });
  await bindings.lifecycleCleanup();
});

test("session.error cancels held or waiting sessions", async () => {
  const { bindings } = fixture();
  await bindings.modelRequestGate(modelRequest("held"));
  const waiting = bindings.modelRequestGate(modelRequest("waiting"));

  await bindings.hostEventDelivery({
    type: "session.error",
    properties: { sessionID: "waiting", error: undefined },
  });
  await assert.rejects(waiting, /canceled/);
  await bindings.hostEventDelivery({
    type: "session.error",
    properties: { sessionID: "held", error: undefined },
  });
  await bindings.lifecycleCleanup();
});

test("anonymous session.error does not cancel unrelated sessions", async () => {
  const { bindings } = fixture();
  await bindings.modelRequestGate(modelRequest("held"));
  const waiting = bindings.modelRequestGate(modelRequest("waiting"));
  await bindings.hostEventDelivery({
    type: "session.error",
    properties: { error: { name: "UnknownError", data: { message: "Plugin failed to load" } } },
  });
  assert.equal(await pendingAfterTurn(waiting), true);
  await bindings.hostEventDelivery({
    type: "session.error",
    properties: { sessionID: "held", error: undefined },
  });
  await waiting;
  await bindings.lifecycleCleanup();
});

test("session.deleted cancels by deleted Session info id", async () => {
  const { bindings } = fixture();
  await bindings.modelRequestGate(modelRequest("deleted"));
  await bindings.hostEventDelivery({
    type: "session.deleted",
    properties: { info: { id: "deleted" } },
  });
  await bindings.lifecycleCleanup();
});

test("duplicate acquire is reported as an invariant failure and rethrown", async () => {
  const { bindings, invariantErrors } = fixture();
  await bindings.modelRequestGate(modelRequest("dup"));
  await assert.rejects(bindings.modelRequestGate(modelRequest("dup")), /duplicate inference permit acquire/);
  assert.equal(invariantErrors.length, 1);
  assert.match(invariantErrors[0], /duplicate inference permit acquire/);
  await bindings.toolBeforeExecution({ sessionID: "dup" });
  await bindings.lifecycleCleanup();
});

for (const event of [
  { type: "session.status", properties: { sessionID: "first", status: { type: "retry" } } },
  { type: "session.compacted", properties: { sessionID: "first" } },
]) {
  test(`${event.type} permits same-session re-inference behind existing waiters`, async () => {
    const { bindings, invariantErrors } = fixture();
    await bindings.modelRequestGate(modelRequest("first"));
    const second = bindings.modelRequestGate(modelRequest("second"));
    await bindings.hostEventDelivery(event);
    const resumed = bindings.modelRequestGate(modelRequest("first"));
    assert.equal(await pendingAfterTurn(resumed), true);
    await second;
    await bindings.hostEventDelivery({ type: "session.idle", properties: { sessionID: "second" } });
    await resumed;
    assert.deepEqual(invariantErrors, []);
    await bindings.lifecycleCleanup();
  });
}

test("dispose cancels existing waits and bypasses later calls even if activation stays true", async () => {
  const { bindings, invariantErrors, setActive } = fixture();
  await bindings.modelRequestGate(modelRequest("held"));
  const waiting = bindings.modelRequestGate(modelRequest("waiting"));
  const canceled = assert.rejects(waiting, /disposed/);
  await bindings.lifecycleCleanup();
  await canceled;
  setActive(true);
  await bindings.modelRequestGate(modelRequest("late"));
  await bindings.toolBeforeExecution({ sessionID: "held" });
  await bindings.hostEventDelivery({ type: "session.idle", properties: { sessionID: "held" } });
  await bindings.lifecycleCleanup();
  assert.deepEqual(invariantErrors, []);
});

test("unrelated events do not release a held permit", async () => {
  const { bindings } = fixture();
  await bindings.modelRequestGate(modelRequest("first"));
  const second = bindings.modelRequestGate(modelRequest("second"));

  await bindings.hostEventDelivery({ type: "file.edited", properties: { file: "x" } });
  assert.equal(await pendingAfterTurn(second), true);
  await bindings.hostEventDelivery({ type: "session.idle", properties: { sessionID: "first" } });
  await second;
  await bindings.hostEventDelivery({ type: "session.idle", properties: { sessionID: "second" } });
  await bindings.lifecycleCleanup();
});
