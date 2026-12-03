import assert from "node:assert/strict";
import test from "node:test";

import {
  KeyedInferenceLimiter,
  resolveInferenceBucket,
} from "../dist/resource/inference-limiter.js";

const policy = Object.freeze({
  default: 3,
  providers: Object.freeze({
    openai: Object.freeze({
      default: 2,
      models: Object.freeze({
        "gpt-5.6-sol": 1,
      }),
    }),
    zai: Object.freeze({
      models: Object.freeze({
        "glm-5.3": 4,
      }),
    }),
  }),
});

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

test("resolves exact model, provider default, then global buckets", () => {
  assert.deepEqual(resolveInferenceBucket(policy, "openai", "gpt-5.6-sol"), {
    key: 'model:["openai","gpt-5.6-sol"]',
    limit: 1,
  });
  assert.deepEqual(resolveInferenceBucket(policy, "openai", "gpt-5.6-luna"), {
    key: 'provider:"openai"',
    limit: 2,
  });
  assert.deepEqual(resolveInferenceBucket(policy, "zai", "glm-5.3"), {
    key: 'model:["zai","glm-5.3"]',
    limit: 4,
  });
  assert.deepEqual(resolveInferenceBucket(policy, "zai", "other"), {
    key: "global",
    limit: 3,
  });
});

test("preserves special provider and model IDs when resolving buckets", () => {
  const special = JSON.parse(
    '{"default":5,"providers":{"__proto__":{"default":2,"models":{"__proto__":1}}}}',
  );
  assert.equal(resolveInferenceBucket(special, "__proto__", "__proto__").limit, 1);
  assert.equal(resolveInferenceBucket(special, "__proto__", "other").limit, 2);
});

test("enforces FIFO within one effective bucket", async () => {
  const limiter = new KeyedInferenceLimiter({ default: 1 });
  await limiter.acquire({ sessionID: "held", providerID: "p", modelID: "m" });

  const order = [];
  const second = limiter
    .acquire({ sessionID: "second", providerID: "p", modelID: "m" })
    .then(() => order.push("second"));
  const third = limiter
    .acquire({ sessionID: "third", providerID: "p", modelID: "m" })
    .then(() => order.push("third"));

  assert.equal(await pendingAfterTurn(second), true);
  assert.equal(await pendingAfterTurn(third), true);

  limiter.release("held");
  await second;
  assert.deepEqual(order, ["second"]);
  assert.equal(await pendingAfterTurn(third), true);

  limiter.release("second");
  await third;
  assert.deepEqual(order, ["second", "third"]);
  limiter.release("third");
});

test("keeps different effective buckets independent", async () => {
  const limiter = new KeyedInferenceLimiter(policy);
  await limiter.acquire({ sessionID: "exact", providerID: "openai", modelID: "gpt-5.6-sol" });
  const blocked = limiter.acquire({ sessionID: "exact-2", providerID: "openai", modelID: "gpt-5.6-sol" });
  assert.equal(await pendingAfterTurn(blocked), true);

  await limiter.acquire({ sessionID: "provider", providerID: "openai", modelID: "other" });
  await limiter.acquire({ sessionID: "global", providerID: "other", modelID: "other" });

  limiter.release("exact");
  await blocked;
  limiter.release("exact-2");
  limiter.release("provider");
  limiter.release("global");
});

test("rejects duplicate acquire for held and waiting sessions", async () => {
  const limiter = new KeyedInferenceLimiter({ default: 1 });
  await limiter.acquire({ sessionID: "held", providerID: "p", modelID: "m" });
  await assert.rejects(
    limiter.acquire({ sessionID: "held", providerID: "p", modelID: "m" }),
    /duplicate inference permit acquire/,
  );

  const waiting = limiter.acquire({ sessionID: "waiting", providerID: "p", modelID: "m" });
  await assert.rejects(
    limiter.acquire({ sessionID: "waiting", providerID: "p", modelID: "m" }),
    /duplicate inference permit acquire/,
  );
  limiter.cancel("waiting");
  await assert.rejects(waiting, /canceled/);
  limiter.release("held");
});

test("release and cancel are idempotent and cancellation frees held capacity", async () => {
  const limiter = new KeyedInferenceLimiter({ default: 1 });
  await limiter.acquire({ sessionID: "first", providerID: "p", modelID: "m" });
  const second = limiter.acquire({ sessionID: "second", providerID: "p", modelID: "m" });

  limiter.cancel("first");
  limiter.cancel("first");
  await second;
  limiter.release("second");
  limiter.release("second");
  limiter.cancel("second");
});

test("release safely cancels a waiter that becomes idle before acquiring", async () => {
  const limiter = new KeyedInferenceLimiter({ default: 1 });
  await limiter.acquire({ sessionID: "held", providerID: "p", modelID: "m" });
  const waiting = limiter.acquire({ sessionID: "waiting", providerID: "p", modelID: "m" });

  limiter.release("waiting");
  await assert.rejects(waiting, /canceled/);
  limiter.release("held");
});

test("dispose rejects waiters, clears accounting, and rejects future acquire", async () => {
  const limiter = new KeyedInferenceLimiter({ default: 1 });
  await limiter.acquire({ sessionID: "held", providerID: "p", modelID: "m" });
  const waiting = limiter.acquire({ sessionID: "waiting", providerID: "p", modelID: "m" });

  limiter.dispose();
  limiter.dispose();
  await assert.rejects(waiting, /disposed/);
  await assert.rejects(
    limiter.acquire({ sessionID: "future", providerID: "p", modelID: "m" }),
    /disposed/,
  );
  limiter.release("held");
});

test("cancel removes a queued Session and reacquiring it joins the FIFO tail", async () => {
  const limiter = new KeyedInferenceLimiter({ default: 1 });
  const acquire = (sessionID) => limiter.acquire({ sessionID, providerID: "p", modelID: "m" });
  await acquire("held");
  const canceled = acquire("reused");
  const next = acquire("next");
  limiter.cancel("reused");
  await assert.rejects(canceled, /canceled/);
  const reused = acquire("reused");
  limiter.release("held");
  await next;
  assert.equal(await pendingAfterTurn(reused), true);
  limiter.release("next");
  await reused;
  limiter.release("reused");
  limiter.dispose();
});

test("cancellation churn does not retain rejected waiters while a permit stays held", async () => {
  const { execFileSync } = await import("node:child_process");
  const moduleURL = new URL("../dist/resource/inference-limiter.js", import.meta.url).href;
  const script = `
    import { KeyedInferenceLimiter } from ${JSON.stringify(moduleURL)};
    const limiter = new KeyedInferenceLimiter({ default: 1 });
    const acquire = sessionID => limiter.acquire({ sessionID, providerID: "p", modelID: "m" });
    const churn = async count => {
      for (let i = 0; i < count; i++) {
        const waiting = acquire("waiting");
        limiter.cancel("waiting");
        await waiting.catch(() => {});
      }
      await new Promise(resolve => setImmediate(resolve));
      global.gc();
      global.gc();
      return process.memoryUsage().heapUsed;
    };
    await acquire("held");
    const before = await churn(1000);
    const after = await churn(30000);
    console.log(after - before);
    limiter.release("held");
    limiter.dispose();
  `;
  const growth = Number(execFileSync(process.execPath, ["--expose-gc", "--input-type=module", "-e", script], { encoding: "utf8", timeout: 30000 }).trim());
  assert.ok(Number.isFinite(growth) && growth < 8 * 1024 * 1024, `retained heap grew by ${growth} bytes`);
});
