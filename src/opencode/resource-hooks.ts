import type { OpenCodeServerBindings } from "@t4lly/opencode-version-adapter";

import type { ParallelPolicy } from "../config/options.js";
import { FolderOrientedAgentsError } from "../errors.js";
import { KeyedInferenceLimiter } from "../resource/inference-limiter.js";

export interface ResourceBindingOptions {
  readonly parallel: ParallelPolicy;
  readonly agentIDs: ReadonlySet<string>;
  readonly isActive: () => boolean;
  readonly onInvariantError?: (error: Error) => Promise<void>;
}

type ResourceBindings = Pick<
  OpenCodeServerBindings,
  "modelRequestGate" | "toolBeforeExecution" | "hostEventDelivery" | "lifecycleCleanup"
>;

function record(value: unknown): Record<string, unknown> | undefined {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : undefined;
}

function stringField(value: unknown, field: string): string | undefined {
  const object = record(value);
  return typeof object?.[field] === "string" ? object[field] : undefined;
}

function sessionIDFromEvent(event: unknown): string | undefined {
  const object = record(event);
  const type = typeof object?.type === "string" ? object.type : undefined;
  const properties = record(object?.properties);
  if (properties === undefined) return undefined;

  switch (type) {
    case "session.idle":
    case "session.compacted":
    case "session.error":
      return stringField(properties, "sessionID");
    case "session.deleted":
      return stringField(properties.info, "id");
    case "session.status": {
      const status = stringField(properties.status, "type");
      return status === "idle" || status === "retry"
        ? stringField(properties, "sessionID")
        : undefined;
    }
    default:
      return undefined;
  }
}

export function createResourceBindings(options: ResourceBindingOptions): ResourceBindings {
  const limiter = new KeyedInferenceLimiter(options.parallel);
  let disposed = false;

  return {
    modelRequestGate: async (input) => {
      if (disposed || !options.isActive()) return;
      if (!options.agentIDs.has(input.agent)) return;

      try {
        await limiter.acquire({
          sessionID: input.sessionID,
          providerID: input.providerID,
          modelID: input.modelID,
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
    toolBeforeExecution: async (input) => {
      if (disposed || !options.isActive()) return;
      limiter.release(input.sessionID);
    },
    hostEventDelivery: async (event) => {
      if (disposed || !options.isActive()) return;
      const sessionID = sessionIDFromEvent(event);
      if (sessionID === undefined) return;

      const type = stringField(event, "type");
      if (type === "session.error" || type === "session.deleted") {
        limiter.cancel(sessionID);
        return;
      }
      limiter.release(sessionID);
    },
    lifecycleCleanup: async () => {
      disposed = true;
      limiter.dispose();
    },
  };
}
