import { randomUUID } from "node:crypto";
import { lstat, open, readFile, readdir, realpath, rename, rm } from "node:fs/promises";
import { join } from "node:path";
import { FolderOrientedAgentsError } from "../errors.js";
import { parsePreset } from "./options.js";
import { getPresetPaths, resolvePresetPaths, type PresetPaths } from "./preset.js";

const SELECTION_FILE = "config.json";
const saving = new Set<string>();

function fail(message: string, cause?: unknown): never {
  throw new FolderOrientedAgentsError(message, cause === undefined ? undefined : { cause });
}

export function requirePresetName(value: unknown): string {
  if (typeof value !== "string") fail("preset name is required");
  return parsePreset(value);
}

export async function readSavedPreset(paths: PresetPaths): Promise<string | undefined> {
  const path = join(paths.foaConfigRoot, SELECTION_FILE);
  let stats;
  try { stats = await lstat(path); }
  catch (cause) {
    if (cause instanceof Error && "code" in cause && cause.code === "ENOENT") return undefined;
    fail(`Preset selection cannot be inspected: ${path}`, cause);
  }
  if (!stats.isFile() || stats.isSymbolicLink()) fail(`Preset selection must be a regular non-link file: ${path}`);
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(await readFile(path));
    const value: unknown = JSON.parse(text);
    // JSON.parse alone silently collapses duplicate object keys. Require a single string member.
    if (!/^\s*\{\s*"(?:[^"\\]|\\.)*"\s*:\s*"(?:[^"\\]|\\.)*"\s*\}\s*$/s.test(text)) fail("Expected exactly one preset field");
    if (value === null || typeof value !== "object" || Array.isArray(value) ||
        Object.keys(value).length !== 1 || !Object.hasOwn(value, "preset")) fail("Expected exactly one preset field");
    return requirePresetName(Reflect.get(value, "preset"));
  } catch (cause) { fail(`Invalid or unreadable preset selection: ${path}`, cause); }
}

export async function listPresetNames(paths: PresetPaths): Promise<string[]> {
  const entries = await readdir(paths.presetsRoot, { withFileTypes: true }).catch(cause =>
    fail(`Preset directory could not be listed: ${paths.presetsRoot}`, cause));
  return entries.filter((entry) => entry.isDirectory() && !entry.isSymbolicLink())
    .map((entry) => entry.name).filter((name) => {
      try { return requirePresetName(name) === name; } catch { return false; }
    }).sort();
}

export async function requirePresetPaths(root: PresetPaths, input: unknown): Promise<PresetPaths> {
  const preset = requirePresetName(input);
  const paths = resolvePresetPaths(root.openCodeConfig, preset);
  if (!(await listPresetNames(root)).includes(preset)) fail(`Preset is not an ordinary direct-child directory: ${preset}`);
  const stats = await lstat(paths.presetRoot);
  if (!stats.isDirectory() || stats.isSymbolicLink()) fail(`Invalid preset directory: ${paths.presetRoot}`);
  return paths;
}

export async function resolveStartupPreset(fallback: string): Promise<{ preset: string; paths: PresetPaths }> {
  const root = getPresetPaths(fallback);
  const preset = (await readSavedPreset(root)) ?? fallback;
  return { preset, paths: await requirePresetPaths(root, preset) };
}

/** The server owns validation and commit; reject overlapping writes per canonical root. */
export async function savePresetSelection(root: PresetPaths, input: unknown,
  validate: (paths: PresetPaths) => Promise<void>, requireActive: () => void): Promise<string> {
  const preset = requirePresetName(input);
  const canonical = await realpath(root.foaConfigRoot);
  const key = process.platform === "win32" ? canonical.toLowerCase() : canonical;
  if (saving.has(key)) fail("Another preset selection is being saved");
  saving.add(key);
  const path = join(root.foaConfigRoot, SELECTION_FILE);
  const temporary = `${path}.${process.pid}.${randomUUID()}.tmp`;
  const lockPath = `${path}.lock`;
  let owned = false;
  let lock: Awaited<ReturnType<typeof open>> | undefined;
  try {
    requireActive();
    // Exclusive creation also protects multiple FOA service processes sharing this root.
    lock = await open(lockPath, "wx", 0o600).catch(cause =>
      fail(`Preset selection lock unavailable: ${lockPath}`, cause));
    await readSavedPreset(root);
    await validate(await requirePresetPaths(root, preset));
    requireActive();
    const handle = await open(temporary, "wx", 0o600);
    owned = true;
    try {
      await handle.writeFile(`${JSON.stringify({ preset })}\n`, "utf8");
      await handle.sync();
    } finally { await handle.close(); }
    // Recheck before committing, including external invalid edits and disposal.
    await readSavedPreset(root);
    requireActive();
    await rename(temporary, path);
    owned = false;
    return preset;
  } catch (cause) {
    return fail(`Preset selection was not saved: ${cause instanceof Error ? cause.message : String(cause)}`, cause);
  } finally {
    try { if (owned) await rm(temporary, { force: true }); } catch { /* preserve prior selection */ }
    if (lock !== undefined) {
      try { await lock.close(); } catch { /* best effort */ }
      try { await rm(lockPath); } catch { /* fail closed on a remaining lock */ }
    }
    saving.delete(key);
  }
}
