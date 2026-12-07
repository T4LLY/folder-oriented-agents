import { createOpenCodeTuiPlugin } from "@t4lly/opencode-version-adapter/tui";
import { PRESET_RPC } from "./opencode/preset-rpc-contract.js";

interface PresetList { active: string; saved: string | null; next: string; generation: string; presets: string[] }
function parseList(value: unknown): PresetList {
  const v = value as Partial<PresetList> | null;
  if (!v || typeof v.active !== "string" || typeof v.next !== "string" || typeof v.generation !== "string" ||
      (v.saved !== null && typeof v.saved !== "string") || !Array.isArray(v.presets) || !v.presets.every(p => typeof p === "string")) {
    throw new Error("Invalid preset list response");
  }
  return v as PresetList;
}

export default createOpenCodeTuiPlugin({
  id: "folder-oriented-agents",
  requiredCapabilities: ["commands", "selection", "toast", "rpc"],
  setup(api) {
    let active = true, busy = false;
    function toast(message: string, variant: "info" | "success" | "error") {
      if (active) api.toast({ title: "FOA preset", message, variant });
    }
    api.registerCommands([{
      id: "folder-oriented-agents.preset", title: "Select FOA preset (next startup)",
      slash: { name: "preset", arguments: true },
      async run(input) {
        if (!active || busy) return;
        busy = true;
        try {
          const location = api.getLocation();
          const list = parseList(await api.callRpc(PRESET_RPC, "list", {}, location));
          if (!active) return;
          // Preset names are directory identities, not whitespace-normalized labels.
          let preset = input;
          if (preset === undefined || preset === "") {
            preset = await api.select({ title: `Active: ${list.active} | Saved: ${list.saved ?? "none"} | Next: ${list.next}`,
              current: list.next, options: list.presets.map(name => ({ title: name, value: name,
                description: [name === list.active ? "Active" : "", name === list.next ? "Next startup" : ""].filter(Boolean).join(" · ") })) });
            if (!active) return;
            if (preset === undefined) { toast("Cancelled; no changes", "info"); return; }
          }
          if (!list.presets.includes(preset)) throw new Error(`Unknown preset: ${preset}`);
          const response = await api.callRpc(PRESET_RPC, "save", { preset, generation: list.generation }, location) as { ok?: unknown; message?: unknown } | null;
          if (!response || typeof response.ok !== "boolean" || typeof response.message !== "string") throw new Error("Invalid preset save response");
          toast(response.message, response.ok ? "success" : "error");
        } catch (error) { toast(error instanceof Error ? error.message : "Preset RPC unavailable or failed; no activation confirmed", "error"); }
        finally { busy = false; }
      },
    }]);
    return () => { active = false; };
  },
});
