import { randomUUID } from "node:crypto";
import type { PluginRpcController } from "@t4lly/opencode-version-adapter";
import type { PresetPaths } from "../config/preset.js";
import { listPresetNames, readSavedPreset, savePresetSelection } from "../config/preset-selection.js";
import { compileV2Preset } from "./preset-preflight.js";
import { PRESET_RPC } from "./preset-rpc-contract.js";

export async function registerPresetRpc(rpc: PluginRpcController, paths: PresetPaths,
  active: string, fallback: string, isActive: () => boolean): Promise<void> {
  const generation = randomUUID();
  function requireActive() { if (!isActive()) throw new Error("FOA generation is no longer active"); }
  await rpc.register(PRESET_RPC, {
    async list(input) {
      requireActive();
      if (input === null || typeof input !== "object" || Array.isArray(input) || Object.keys(input).length) throw new Error("Invalid list input");
      const saved = (await readSavedPreset(paths)) ?? null;
      const presets = await listPresetNames(paths);
      requireActive();
      return { active, saved, next: saved ?? fallback, presets, generation };
    },
    async save(input) {
      try {
        requireActive();
        if (input === null || typeof input !== "object" || Array.isArray(input) || Object.keys(input).length !== 2 ||
            !Object.hasOwn(input, "preset") || !Object.hasOwn(input, "generation") || Reflect.get(input, "generation") !== generation) {
          throw new Error("Invalid or stale preset request; reopen /preset");
        }
        const preset = await savePresetSelection(paths, Reflect.get(input, "preset"), async candidate => {
          await compileV2Preset(candidate, false);
        }, requireActive);
        return { ok: true, message: `Saved ${preset}. Active: ${active}. Restart OpenCode service to apply.` };
      } catch (error) {
        return { ok: false, message: error instanceof Error ? error.message : String(error) };
      }
    },
  });
}
