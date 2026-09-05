import type { Hooks } from "@opencode-ai/plugin";

import type { ParallelPolicy } from "../config/options.js";
import { FolderOrientedAgentsError } from "../errors.js";
import { KeyedInferenceLimiter } from "../resource/inference-limiter.js";

export interface ResourceHookOptions {
  readonly parallel: ParallelPolicy;
  readonly agentIDs: ReadonlySet<string>;
  readonly isActive: () => boolean;
  readonly onInvariantError?: (error: Error) => Promise<void>;
}

function sessionIDFromEvent(event: Parameters<NonNullable<Hooks["event"]>>[0]["event"]): string | undefined {
  switch (event.type) {
    case "session.idle":
    case "session.compacted":
    case "session.error":
      return event.properties.sessionID;
    case "session.deleted":
      return event.properties.info.id;
    case "session.status":
      return event.properties.status.type === "idle" || event.properties.status.type === "retry"
        ? event.properties.sessionID
        : undefined;
    default:
      return undefined;
  }
}

export function createResourceHooks(options: ResourceHookOptions): Pick<
  Hooks,
  "chat.params" | "tool.execute.before" | "event" | "dispose"
> {
  const limiter = new KeyedInferenceLimiter(options.parallel);
  let disposed = false;

  return {
    "chat.params": async (input) => {
      if (disposed || !options.isActive()) return;
      if (!options.agentIDs.has(input.agent)) return;

      try {
        await limiter.acquire({
          sessionID: input.sessionID,
          providerID: input.model.providerID,
          modelID: input.model.id,
        });
      } catch (error) {
        if (
          error instanceof FolderOrientedAgentsError &&
          error.message.startsWith("duplicate inference permit acquire")
        ) {
          await options.onInvariantError?.(error);
        }
        throw error;
      }
    },
    "tool.execute.before": async (input) => {
      if (disposed || !options.isActive()) return;
      limiter.release(input.sessionID);
    },
    event: async ({ event }) => {
      if (disposed || !options.isActive()) return;
      const sessionID = sessionIDFromEvent(event);
      if (sessionID === undefined) return;

      if (event.type === "session.error" || event.type === "session.deleted") {
        limiter.cancel(sessionID);
        return;
      }
      limiter.release(sessionID);
    },
    dispose: async () => {
      disposed = true;
      limiter.dispose();
    },
  };
}
