import type { Plugin, PluginInput } from "@opencode-ai/plugin";

const SERVICE_NAME = "folder-oriented-agents";

async function logOpenCode(
  client: PluginInput["client"],
  level: "debug" | "info" | "warn" | "error",
  message: string,
  extra?: Record<string, unknown>,
): Promise<void> {
  await client.app.log({
    body: {
      service: SERVICE_NAME,
      level,
      message,
      ...(extra === undefined ? {} : { extra }),
    },
  });
}

const FolderOrientedAgentsPlugin: Plugin = async () => ({});

export default FolderOrientedAgentsPlugin;
