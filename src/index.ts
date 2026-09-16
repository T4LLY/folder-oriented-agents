import type { PluginModule } from "@opencode-ai/plugin";

import FolderOrientedAgentsPlugin from "./opencode/plugin.js";

export { FolderOrientedAgentsError } from "./errors.js";
export {
  compileOpenCodeAgent,
  installOpenCodeConfig,
  OPENCODE_BUILTIN_AGENT_IDS,
  planOpenCodeConfig,
} from "./opencode/compile-config.js";

const FolderOrientedAgentsModule: PluginModule = {
  id: "folder-oriented-agents",
  // OpenCode v2 is intentionally unsupported for now. Do not add `setup` until
  // FOA config activation is fully represented by the shared version adapter.
  server: FolderOrientedAgentsPlugin,
};

export default FolderOrientedAgentsModule;
