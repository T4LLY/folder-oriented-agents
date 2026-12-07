import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, readdir, rm, symlink, writeFile, access } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { getPresetPaths } from "../dist/config/preset.js";
import { readSavedPreset, resolveStartupPreset, listPresetNames, savePresetSelection } from "../dist/config/preset-selection.js";
import { registerPresetRpc } from "../dist/opencode/preset-rpc.js";
import tui from "../dist/tui.js";

async function fixture(t, presets = ["default", "coding"]) {
  const base = await mkdtemp(join(tmpdir(), "foa-preset-"));
  const previous = process.env.XDG_CONFIG_HOME;
  process.env.XDG_CONFIG_HOME = base;
  t.after(async () => { if (previous === undefined) delete process.env.XDG_CONFIG_HOME; else process.env.XDG_CONFIG_HOME = previous; await rm(base, { recursive: true, force: true }); });
  const paths = getPresetPaths("default");
  const file = join(paths.foaConfigRoot, "config.json");
  for (const preset of presets) {
    const root = getPresetPaths(preset).orchestratorRoot;
    await mkdir(join(root, "child"), { recursive: true });
    for (const [dir, files] of [[root, { "agent.md": "root", "settings.json": "{}" }], [join(root,"child"), { "agent.md": "child", "settings.json": "{}", "parent.md": "delegate", "description.md": "child" }]]) {
      for (const [name, text] of Object.entries(files)) await writeFile(join(dir,name), text);
    }
  }
  return { paths, file };
}

async function rpcFixture(t, presets) {
  const f = await fixture(t, presets);
  let handlers, active = true;
  await registerPresetRpc({ async register(_definition, value) { handlers = value; return {}; } }, f.paths, "default", "default", () => active);
  const list = await handlers.list({});
  return { ...f, handlers, list, stop: () => { active = false; } };
}

test("startup precedence, no migration, malformed file fails closed", async t => {
  const { file } = await fixture(t);
  assert.equal((await resolveStartupPreset("coding")).preset, "coding");
  await assert.rejects(access(file), { code: "ENOENT" });
  await writeFile(file, '{"preset":"default"}');
  assert.equal((await resolveStartupPreset("coding")).preset, "default");
  for (const text of ['{}','{"preset":null}','{"preset":"../coding"}','{"preset":"coding","parallel":1}', '{', '{"preset":"C:foo"}', '{"preset":"default","preset":"coding"}']) {
    await writeFile(file,text);
    await assert.rejects(resolveStartupPreset("coding"), /Invalid or unreadable preset selection/);
    assert.equal(await readFile(file,"utf8"),text);
  }
  await writeFile(file, '{"preset":"absent"}');
  await assert.rejects(resolveStartupPreset("coding"), /ordinary direct-child/);
});

test("directory and file links are refused", async t => {
  const { paths, file } = await fixture(t);
  const target = join(paths.presetsRoot,"coding");
  await symlink(target, join(paths.presetsRoot,"link"), "junction");
  assert.deepEqual(await listPresetNames(paths), ["coding","default"]);
  await writeFile(file, '{"preset":"link"}');
  await assert.rejects(resolveStartupPreset("default"), /ordinary direct-child/);
  await rm(file);
  await mkdir(file);
  await assert.rejects(readSavedPreset(paths), /regular non-link/);
});

test("RPC validates read-only and saves next startup, never changes active generation", async t => {
  const { handlers, list, file } = await rpcFixture(t);
  assert.equal(list.saved,null);
  assert.equal(list.active,"default");
  assert.deepEqual(list.presets,["coding","default"]);
  const order = join(getPresetPaths("coding").orchestratorRoot,"order.json");
  const response = await handlers.save({ generation:list.generation, preset:"coding" });
  assert.equal(response.ok,true,response.message);
  assert.deepEqual(JSON.parse(await readFile(file,"utf8")),{preset:"coding"});
  await assert.rejects(access(order), { code:"ENOENT" });
  assert.equal((await handlers.list({})).active,"default");
  assert.equal((await handlers.list({})).next,"coding");
  assert.equal((await resolveStartupPreset("default")).preset,"coding");
});

test("invalid hierarchy, stale request and invalid prior file preserve bytes", async t => {
  const { handlers, list, file, stop } = await rpcFixture(t);
  const original = '{"preset":"default"}\n';
  await writeFile(file,original);
  await writeFile(join(getPresetPaths("coding").orchestratorRoot,"settings.json"),'{"variant":"unsupported"}');
  for (const input of [{ generation:list.generation,preset:"coding" },{ generation:"stale",preset:"default" },{ generation:list.generation,preset:"../default" }]) {
    assert.equal((await handlers.save(input)).ok,false);
    assert.equal(await readFile(file,"utf8"),original);
  }
  await writeFile(file,'broken');
  assert.equal((await handlers.save({generation:list.generation,preset:"default"})).ok,false);
  assert.equal(await readFile(file,"utf8"),'broken');
  stop();
  assert.equal((await handlers.save({generation:list.generation,preset:"default"})).ok,false);
});

test("overlapping saves rejected; stale generation before commit removes temporary file", async t => {
  const { paths,file } = await fixture(t);
  await writeFile(file,'{"preset":"default"}');
  let entered, unblock;
  const wait = new Promise(resolve => { entered=resolve; });
  const block = new Promise(resolve => { unblock=resolve; });
  const first = savePresetSelection(paths,"coding",async () => { entered(); await block; },()=>{});
  await wait;
  await assert.rejects(savePresetSelection(paths,"default",async()=>{},()=>{}), /Another preset/);
  unblock(); await first;
  const lock = `${file}.lock`;
  await writeFile(lock, "");
  await assert.rejects(savePresetSelection(paths,"default",async()=>{},()=>{}), /lock unavailable/);
  assert.equal(await readFile(lock,"utf8"), "");
  await rm(lock);
  let checks=0;
  await assert.rejects(savePresetSelection(paths,"default",async()=>{},()=>{ if (++checks===3) throw Error("disposed"); }), /disposed/);
  assert.equal(JSON.parse(await readFile(file,"utf8")).preset,"coding");
  assert.deepEqual((await readdir(paths.foaConfigRoot)).sort(),["config.json","presets"]);
});

test("native TUI boundary: cancel, direct save, location change", async t => {
  const { handlers,list } = await rpcFixture(t);
  let commands, selection, directory = "/a", saves=0, selected, changeLocation=false;
  const toasts=[];
  const host={ app:{version:"2.4.4"}, get location(){return {directory};},
    keymap:{layer(factory){commands=factory().commands;}},
    ui:{slot({render}){render();return ()=>{};},dialog:{async select(input){selection=input;if(changeLocation)directory="/b";return selected;}},toast:{show(value){toasts.push(value);}}},
    client:{rpc(){return {list:handlers.list,save:async input=>{saves++;return handlers.save(input);}};}} };
  const cleanup=await tui.setup(host);
  t.after(cleanup);
  await commands[0].run();
  assert.match(selection.title,/Active: default.*Saved: none/);
  assert.equal(saves,0);
  await commands[0].run("coding");
  assert.equal(saves,1);
  assert.match(toasts.at(-1).message,/Restart OpenCode/);
  selected="default";changeLocation=true;
  await commands[0].run();
  assert.equal(saves,1);
  assert.match(toasts.at(-1).message,/location changed/);
  assert.equal(list.active,"default");
});


test("native TUI preserves exact preset identities and never trims an argument into another preset", async t => {
  const { handlers, file } = await rpcFixture(t, ["default", "coding", " coding"]);
  let commands, selection, selected, dialogs = 0;
  const writes = [], toasts = [];
  const host = { app: { version: "2.4.4" }, location: { directory: "/a" },
    keymap: { layer(factory) { commands = factory().commands; } },
    ui: { slot({ render }) { render(); return () => {}; },
      dialog: { async select(input) { dialogs++; selection = input; return selected; } },
      toast: { show(value) { toasts.push(value); } } },
    client: { rpc() { return { list: handlers.list, save: async input => {
      writes.push(input.preset); return handlers.save(input);
    } }; } } };
  const cleanup = await tui.setup(host);
  t.after(cleanup);
  const command = commands[0];
  await command.run(" coding");
  assert.deepEqual(writes, [" coding"]);
  assert.equal(JSON.parse(await readFile(file, "utf8")).preset, " coding");
  const saved = await readFile(file, "utf8");
  for (const invalid of ["coding ", "   "]) {
    await command.run(invalid);
    assert.equal(toasts.at(-1).variant, "error");
    assert.equal(await readFile(file, "utf8"), saved);
  }
  assert.equal(dialogs, 0);
  assert.deepEqual(writes, [" coding"]);
  await command.run("coding");
  assert.equal(JSON.parse(await readFile(file, "utf8")).preset, "coding");
  selected = " coding";
  await command.run("");
  assert.equal(dialogs, 1);
  assert.ok(selection.options.some(option => option.value === " coding"));
  assert.deepEqual(writes, [" coding", "coding", " coding"]);
  assert.equal(JSON.parse(await readFile(file, "utf8")).preset, " coding");
  assert.equal((await handlers.list({})).active, "default");
});
