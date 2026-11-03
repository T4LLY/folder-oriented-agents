import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";

import { parseProbeArgs, runV2Probe } from "../scripts/probe-opencode-v2.mjs";
import { planV2AgentRegistration } from "../dist/opencode/v2-agent.js";
import { planV2AgentPermissions } from "../dist/opencode/v2-permission.js";
import { auditV2Activation } from "../dist/opencode/v2-activation-audit.js";
import { getPresetPaths } from "../dist/config/preset.js";
import { loadHierarchy } from "../dist/hierarchy/loader.js";
import { compileHierarchyPrompts } from "../dist/hierarchy/compiler.js";
import { planHierarchyAgents } from "../dist/hierarchy/agent-plan.js";

async function fixture(run) {
  const dir = await mkdtemp(join(tmpdir(), "foa-v2-probe-"));
  const previous = process.env.XDG_CONFIG_HOME;
  process.env.XDG_CONFIG_HOME = dir;
  try {
    const root = getPresetPaths("default").orchestratorRoot;
    await mkdir(join(root, "child"), { recursive: true });
    await writeFile(join(root, "agent.md"), "main\n");
    await writeFile(join(root, "settings.json"), "{}\n");
    await writeFile(join(root, "child", "agent.md"), "child\n");
    await writeFile(join(root, "child", "parent.md"), "delegate\n");
    await writeFile(join(root, "child", "description.md"), "child description\n");
    await writeFile(join(root, "child", "settings.json"), "{}\n");
    return await run();
  } finally {
    if (previous === undefined) delete process.env.XDG_CONFIG_HOME;
    else process.env.XDG_CONFIG_HOME = previous;
    await rm(dir, { recursive: true, force: true });
  }
}

function nativeAgents(plans) {
  const definitions = planV2AgentRegistration(plans);
  const policies = planV2AgentPermissions(plans);
  return plans.map((plan) => ({
    id: plan.id,
    mode: definitions[plan.id].mode,
    system: definitions[plan.id].prompt,
    description: definitions[plan.id].description,
    request: { settings: {} },
    permissions: policies[plan.id].flatMap((group) => group.rules.map((rule) => ({
      action: group.permission,
      resource: rule.pattern,
      effect: rule.action,
    }))),
  }));
}

const response = (data, status = 200) => ({ ok: status === 200 || status === 204, status, json: async () => data });

test("native probe arguments reject unknown and credential-bearing endpoints", () => {
  assert.equal(parseProbeArgs(["--reload"]).reload, true);
  assert.throws(() => parseProbeArgs(["--url", "http://u:p@localhost:4096"]), /credentials/);
  assert.throws(() => parseProbeArgs(["--bad"]), /Unknown argument/);
});

test("native API probe checks live results and explicitly requested reload", () => fixture(async () => {
  const plans = planHierarchyAgents(compileHierarchyPrompts(await loadHierarchy(getPresetPaths("default").orchestratorRoot)));
  const calls = [];
  const messages = [];
  const count = await runV2Probe(parseProbeArgs(["--reload"]), {
    fetcher: async (url, options) => {
      calls.push([url.pathname, options.method ?? "GET"]);
      return response(url.pathname === "/api/plugin" ? { data: [{ id: "folder-oriented-agents", state: { status: "active" } }] } : url.pathname === "/api/agent" ? { data: nativeAgents(plans) } : undefined, url.pathname === "/api/location/reload" ? 204 : 200);
    },
    log: (message) => messages.push(message),
  });
  assert.equal(count, 2);
  assert.deepEqual(calls, [["/api/plugin", "GET"], ["/api/agent", "GET"], ["/api/location/reload", "POST"], ["/api/plugin", "GET"], ["/api/agent", "GET"]]);
  assert.equal(messages.filter((message) => message.startsWith("PASS")).length, 2);
}));

test("native API probe accepts unrelated trailing rules but rejects later wildcard grants", () => fixture(async () => {
  const plans = planHierarchyAgents(compileHierarchyPrompts(await loadHierarchy(getPresetPaths("default").orchestratorRoot)));
  const agents = nativeAgents(plans);
  agents[0].permissions.push({ action: "read", resource: "*", effect: "ask" });
  const fetcher = async (url) => response(url.pathname === "/api/plugin"
    ? { data: [{ id: "folder-oriented-agents", state: { status: "active" } }] }
    : { data: agents });
  assert.equal(await runV2Probe(parseProbeArgs([]), { fetcher, log() {} }), 2);
  agents[0].permissions.push({ action: "*", resource: "*", effect: "allow" });
  await assert.rejects(runV2Probe(parseProbeArgs([]), { fetcher, log() {} }),
    /changed or missing permission suffix/);
}));

test("native API probe rejects concrete host rules that override a FOA wildcard namespace", async () => {
  const plans = [{ id: "orchestrator", mode: "primary", prompt: "main", settings: { permission: "deny" }, directChildIds: [] }];
  const agents = nativeAgents(plans);
  const audit = () => auditV2Activation({ agent: { list: async () => ({ data: agents }) } }, plans);
  await audit();
  // Last match wins: this later concrete rule re-allows read despite FOA's "*" deny.
  agents[0].permissions.push({ action: "read", resource: "*", effect: "allow" });
  await assert.rejects(audit(), /changed or missing permission suffix/);
});

test("native API probe fails on missing permissions or a failing reload", () => fixture(async () => {
  const plans = planHierarchyAgents(compileHierarchyPrompts(await loadHierarchy(getPresetPaths("default").orchestratorRoot)));
  const agents = nativeAgents(plans);
  agents[0].permissions.pop();
  await assert.rejects(runV2Probe(parseProbeArgs([]), {
    fetcher: async (url) => response(url.pathname === "/api/plugin" ? { data: [{ id: "folder-oriented-agents", state: { status: "active" } }] } : { data: agents }), log() {},
  }), /permission suffix/);
  await assert.rejects(runV2Probe(parseProbeArgs(["--reload"]), {
    fetcher: async (url) => response(url.pathname === "/api/plugin" ? { data: [{ id: "folder-oriented-agents", state: { status: "active" } }] } : url.pathname === "/api/agent" ? { data: nativeAgents(plans) } : undefined, url.pathname === "/api/location/reload" ? 503 : 200), log() {},
  }), /HTTP 503/);
}));

test("native API probe diagnoses a missing FOA plugin with host location and registered IDs", () => fixture(async () => {
  const calls = [];
  await assert.rejects(runV2Probe(parseProbeArgs([]), {
    fetcher: async (url) => {
      calls.push(url.pathname);
      return response({ location: { directory: "C:/wrong-project" }, data: [
        { id: "other-plugin", state: { status: "active" } },
      ] });
    },
    log() {},
  }), (error) => {
    assert.match(error.message, /FOA plugin is not active: not registered/);
    assert.match(error.message, /API location: C:\/wrong-project/);
    assert.match(error.message, /other-plugin \(active\)/);
    assert.match(error.message, /opencode\.jsonc/);
    assert.match(error.message, /npm run build/);
    return true;
  });
  assert.deepEqual(calls, ["/api/plugin"]);
}));

test("native API probe rejects a failed plugin state before checking Agents", () => fixture(async () => {
  await assert.rejects(runV2Probe(parseProbeArgs([]), {
    fetcher: async () => response({ data: [{ id: "folder-oriented-agents", state: { status: "failed", error: "native setup error" } }] }),
    log() {},
  }), /native setup error/);
}));

test("native API probe reports unreachable server URL, cause and launch command", () => fixture(async () => {
  const failure = new TypeError("fetch failed", {
    cause: Object.assign(new Error("connect refused"), { code: "ECONNREFUSED" }),
  });
  await assert.rejects(runV2Probe(parseProbeArgs(["--url", "http://127.0.0.1:4096"]), {
    fetcher: async () => { throw failure; },
    log() {},
  }), (error) => {
    assert.equal(error.cause, failure);
    assert.match(error.message, /GET http:\/\/127\.0\.0\.1:4096\/api\/plugin/);
    assert.match(error.message, /ECONNREFUSED/);
    assert.match(error.message, /opencode2 serve --hostname 127\.0\.0\.1 --port 4096/);
    return true;
  });
}));

test("native API probe explains authentication failure", () => fixture(async () => {
  await assert.rejects(runV2Probe(parseProbeArgs([]), {
    fetcher: async () => response(null, 401),
    log() {},
  }), /HTTP 401.*OPENCODE_PASSWORD/);
}));

test("native reload retries a transient empty plugin generation before validating Agents", () => fixture(async () => {
  const plans = planHierarchyAgents(compileHierarchyPrompts(await loadHierarchy(getPresetPaths("default").orchestratorRoot)));
  let reloaded = false;
  let reloadReads = 0;
  let elapsed = 0;
  const messages = [];
  const count = await runV2Probe(parseProbeArgs(["--reload"]), {
    fetcher: async (url) => {
      if (url.pathname === "/api/location/reload") {
        reloaded = true;
        return response(null, 204);
      }
      if (url.pathname === "/api/plugin") {
        const status = reloaded && ++reloadReads < 3 ? [] : [{ id: "folder-oriented-agents", state: { status: "active" } }];
        return response({ location: { directory: "test-project" }, data: status });
      }
      return response({ data: nativeAgents(plans) });
    },
    log: (message) => messages.push(message),
    reloadWait: { now: () => elapsed, pause: async (ms) => { elapsed += ms; }, intervalMs: 250, timeoutMs: 1000 },
  });
  assert.equal(count, 2);
  assert.equal(reloadReads, 3);
  assert.equal(elapsed, 500);
  assert.deepEqual(messages.filter((message) => message.startsWith("PASS")).map((message) => message.split(" - ")[0]), ["PASS: native agent.list", "PASS: native reload -> agent.list"]);
}));

test("native reload reports persistent empty plugin generation as a host reload failure", () => fixture(async () => {
  const plans = planHierarchyAgents(compileHierarchyPrompts(await loadHierarchy(getPresetPaths("default").orchestratorRoot)));
  let reloaded = false;
  let elapsed = 0;
  let reads = 0;
  await assert.rejects(runV2Probe(parseProbeArgs(["--reload"]), {
    fetcher: async (url) => {
      if (url.pathname === "/api/location/reload") { reloaded = true; return response(null, 204); }
      if (url.pathname === "/api/plugin") {
        if (reloaded) reads++;
        return response({ location: { directory: "test-project" }, data: reloaded ? [] : [{ id: "folder-oriented-agents", state: { status: "active" } }] });
      }
      return response({ data: nativeAgents(plans) });
    },
    log() {},
    reloadWait: { now: () => elapsed, pause: async (ms) => { elapsed += ms; }, intervalMs: 100, timeoutMs: 300 },
  }), (error) => {
    assert.match(error.message, /reload did not restore FOA within 300ms/);
    assert.match(error.message, /registered plugins: \(none\)/);
    assert.match(error.message, /Initial Agent registration passed/);
    return true;
  });
  assert.equal(elapsed, 300);
  assert.equal(reads, 4);
}));

test("native reload fails immediately when the restarted FOA plugin reports an error", () => fixture(async () => {
  const plans = planHierarchyAgents(compileHierarchyPrompts(await loadHierarchy(getPresetPaths("default").orchestratorRoot)));
  let reloaded = false;
  let reads = 0;
  await assert.rejects(runV2Probe(parseProbeArgs(["--reload"]), {
    fetcher: async (url) => {
      if (url.pathname === "/api/location/reload") { reloaded = true; return response(null, 204); }
      if (url.pathname === "/api/plugin") {
        if (reloaded) reads++;
        return response({ data: [{ id: "folder-oriented-agents", state: reloaded
          ? { status: "failed", error: "reload setup failed" }
          : { status: "active" } }] });
      }
      return response({ data: nativeAgents(plans) });
    },
    log() {},
    reloadWait: { pause: async () => { throw Error("must not retry a failed setup"); } },
  }), /reload setup failed/);
  assert.equal(reads, 1);
}));

test("native reload does not accept the stale pre-reload generation after a fixture change", () => fixture(async () => {
  const root = getPresetPaths("default").orchestratorRoot;
  const before = planHierarchyAgents(compileHierarchyPrompts(await loadHierarchy(root)));
  let after;
  let reloaded = false;
  let staleReads = 0;
  let elapsed = 0;
  const count = await runV2Probe(parseProbeArgs(["--reload"]), {
    prepareReload: async (orchestratorRoot) => {
      await writeFile(join(orchestratorRoot, "agent.md"), "main after reload\n");
      after = planHierarchyAgents(compileHierarchyPrompts(await loadHierarchy(orchestratorRoot)));
    },
    fetcher: async (url) => {
      if (url.pathname === "/api/location/reload") { reloaded = true; return response(null, 204); }
      if (url.pathname === "/api/plugin") return response({ data: [{ id: "folder-oriented-agents", state: { status: "active" } }] });
      // The old generation stays visible (and active) for two reads after the reload response.
      const stale = !reloaded || ++staleReads <= 2;
      return response({ data: nativeAgents(stale ? before : after) });
    },
    log() {},
    reloadWait: { now: () => elapsed, pause: async (ms) => { elapsed += ms; }, intervalMs: 100, timeoutMs: 1000 },
  });
  assert.equal(count, 2);
  assert.equal(staleReads, 3);
  assert.equal(elapsed, 200);
}));

test("native reload fails when only the stale generation remains visible", () => fixture(async () => {
  const before = planHierarchyAgents(compileHierarchyPrompts(await loadHierarchy(getPresetPaths("default").orchestratorRoot)));
  let elapsed = 0;
  await assert.rejects(runV2Probe(parseProbeArgs(["--reload"]), {
    prepareReload: async (orchestratorRoot) => writeFile(join(orchestratorRoot, "agent.md"), "main after reload\n"),
    fetcher: async (url) => url.pathname === "/api/location/reload" ? response(null, 204)
      : response(url.pathname === "/api/plugin"
        ? { data: [{ id: "folder-oriented-agents", state: { status: "active" } }] }
        : { data: nativeAgents(before) }),
    log() {},
    reloadWait: { now: () => elapsed, pause: async (ms) => { elapsed += ms; }, intervalMs: 100, timeoutMs: 300 },
  }), /reload did not restore FOA within 300ms.*changed mode or prompt for orchestrator/s);
}));

test("native reload without a fixture change warns that the generation is not distinguishable", () => fixture(async () => {
  const plans = planHierarchyAgents(compileHierarchyPrompts(await loadHierarchy(getPresetPaths("default").orchestratorRoot)));
  const messages = [];
  await runV2Probe(parseProbeArgs(["--reload"]), {
    fetcher: async (url) => url.pathname === "/api/location/reload" ? response(null, 204)
      : response(url.pathname === "/api/plugin"
        ? { data: [{ id: "folder-oriented-agents", state: { status: "active" } }] }
        : { data: nativeAgents(plans) }),
    log: (message) => messages.push(message),
  });
  assert.ok(messages.some((message) => /cannot be distinguished/.test(message)));
}));

test("native reload retries transient API failures but not authentication failures", () => fixture(async () => {
  const plans = planHierarchyAgents(compileHierarchyPrompts(await loadHierarchy(getPresetPaths("default").orchestratorRoot)));
  const active = { data: [{ id: "folder-oriented-agents", state: { status: "active" } }] };
  let reloaded = false;
  let reads = 0;
  let elapsed = 0;
  const reloadWait = { now: () => elapsed, pause: async (ms) => { elapsed += ms; }, intervalMs: 100, timeoutMs: 1000 };
  const count = await runV2Probe(parseProbeArgs(["--reload"]), {
    fetcher: async (url) => {
      if (url.pathname === "/api/location/reload") { reloaded = true; return response(null, 204); }
      if (reloaded && url.pathname === "/api/plugin") {
        reads++;
        if (reads === 1) throw new TypeError("fetch failed", { cause: Object.assign(new Error("reset"), { code: "ECONNRESET" }) });
        if (reads === 2) return response(null, 503);
      }
      if (reloaded && url.pathname === "/api/agent" && reads === 3) return response(null, 502);
      return response(url.pathname === "/api/plugin" ? active : { data: nativeAgents(plans) });
    },
    log() {},
    reloadWait,
  });
  assert.equal(count, 2);
  assert.equal(reads, 4);
  assert.equal(elapsed, 300);

  reloaded = false;
  await assert.rejects(runV2Probe(parseProbeArgs(["--reload"]), {
    fetcher: async (url) => {
      if (url.pathname === "/api/location/reload") { reloaded = true; return response(null, 204); }
      if (reloaded) return response(null, 401);
      return response(url.pathname === "/api/plugin" ? active : { data: nativeAgents(plans) });
    },
    log() {},
    reloadWait: { pause: async () => { throw Error("must not retry an authentication failure"); } },
  }), /HTTP 401/);
}));
