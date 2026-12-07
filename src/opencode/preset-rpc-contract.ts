import type { PluginRpcDefinition } from "@t4lly/opencode-version-adapter";

const text = { type: "string", minLength: 1 };
function record(properties: Record<string, object>) {
  return { type: "object", properties, required: Object.keys(properties), additionalProperties: false };
}
export const PRESET_RPC: PluginRpcDefinition = {
  id: "folder-oriented-agents.preset",
  methods: {
    list: { input: record({}), output: record({ active: text, saved: { type: ["string", "null"] }, next: text,
      generation: text, presets: { type: "array", items: text } }) },
    save: { input: record({ generation: text, preset: text }), output: record({ ok: { type: "boolean" }, message: text }) },
  },
  events: {},
};
