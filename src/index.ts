import type { PluginModule } from "@opencode-ai/plugin";

import FolderOrientedAgentsPlugin from "./opencode/plugin.js";
import { prepareV2Setup } from "./opencode/v2-plugin.js";

export { FolderOrientedAgentsError } from "./errors.js";
export {
  compileOpenCodeAgent,
  installOpenCodeConfig,
  OPENCODE_BUILTIN_AGENT_IDS,
  planOpenCodeConfig,
} from "./opencode/compile-config.js";

const FolderOrientedAgentsModule: PluginModule & {
  setup: typeof prepareV2Setup;
} = {
  id: "folder-oriented-agents",
  server: FolderOrientedAgentsPlugin,
  setup: prepareV2Setup,
};

export default FolderOrientedAgentsModule;
