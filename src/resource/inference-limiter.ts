import type { ParallelPolicy } from "../config/options.js";
import { FolderOrientedAgentsError } from "../errors.js";

export interface InferencePermitRequest {
  readonly sessionID: string;
  readonly providerID: string;
  readonly modelID: string;
}

export interface ResolvedInferenceBucket {
  readonly key: string;
  readonly limit: number;
}

export interface InferenceLimiter {
  acquire(input: InferencePermitRequest): Promise<void>;
  release(sessionID: string): void;
  cancel(sessionID: string): void;
  dispose(): void;
}

interface Waiter {
  readonly sessionID: string;
  readonly bucketKey: string;
  readonly resolve: () => void;
  readonly reject: (error: Error) => void;
  canceled: boolean;
}

interface BucketState {
  readonly limit: number;
  active: number;
  readonly queue: Waiter[];
}

function hasOwn<T extends object>(value: T, key: PropertyKey): boolean {
  return Object.hasOwn(value, key);
}

function globalBucket(limit: number): ResolvedInferenceBucket {
  return Object.freeze({ key: "global", limit });
}

function providerBucket(providerID: string, limit: number): ResolvedInferenceBucket {
  return Object.freeze({ key: `provider:${JSON.stringify(providerID)}`, limit });
}

function modelBucket(providerID: string, modelID: string, limit: number): ResolvedInferenceBucket {
  return Object.freeze({ key: `model:${JSON.stringify([providerID, modelID])}`, limit });
}

export function resolveInferenceBucket(
  policy: ParallelPolicy,
  providerID: string,
  modelID: string,
): ResolvedInferenceBucket {
  const provider =
    policy.providers !== undefined && hasOwn(policy.providers, providerID)
      ? policy.providers[providerID]
      : undefined;

  if (provider?.models !== undefined && hasOwn(provider.models, modelID)) {
    return modelBucket(providerID, modelID, provider.models[modelID]!);
  }
  if (provider?.default !== undefined) return providerBucket(providerID, provider.default);
  return globalBucket(policy.default);
}

function canceledError(sessionID: string): FolderOrientedAgentsError {
  return new FolderOrientedAgentsError(`inference permit canceled for session: ${sessionID}`);
}

function disposedError(sessionID: string): FolderOrientedAgentsError {
  return new FolderOrientedAgentsError(`inference limiter disposed while session was waiting: ${sessionID}`);
}

export class KeyedInferenceLimiter implements InferenceLimiter {
  readonly #policy: ParallelPolicy;
  readonly #buckets = new Map<string, BucketState>();
  readonly #heldBySession = new Map<string, string>();
  readonly #waitingBySession = new Map<string, Waiter>();
  #disposed = false;

  constructor(policy: ParallelPolicy) {
    this.#policy = policy;
  }

  acquire(input: InferencePermitRequest): Promise<void> {
    if (this.#disposed) return Promise.reject(disposedError(input.sessionID));
    if (this.#heldBySession.has(input.sessionID) || this.#waitingBySession.has(input.sessionID)) {
      return Promise.reject(
        new FolderOrientedAgentsError(`duplicate inference permit acquire for session: ${input.sessionID}`),
      );
    }

    const resolved = resolveInferenceBucket(this.#policy, input.providerID, input.modelID);
    const bucket = this.#getBucket(resolved);
    if (bucket.active < bucket.limit) {
      bucket.active += 1;
      this.#heldBySession.set(input.sessionID, resolved.key);
      return Promise.resolve();
    }

    return new Promise<void>((resolve, reject) => {
      const waiter: Waiter = {
        sessionID: input.sessionID,
        bucketKey: resolved.key,
        resolve,
        reject,
        canceled: false,
      };
      bucket.queue.push(waiter);
      this.#waitingBySession.set(input.sessionID, waiter);
    });
  }

  release(sessionID: string): void {
    const waiting = this.#waitingBySession.get(sessionID);
    if (waiting !== undefined) {
      this.#cancelWaiter(waiting, canceledError(sessionID));
      return;
    }

    const bucketKey = this.#heldBySession.get(sessionID);
    if (bucketKey === undefined) return;
    this.#heldBySession.delete(sessionID);

    const bucket = this.#buckets.get(bucketKey);
    if (bucket === undefined) return;
    if (bucket.active > 0) bucket.active -= 1;
    this.#promote(bucketKey, bucket);
  }

  cancel(sessionID: string): void {
    const waiting = this.#waitingBySession.get(sessionID);
    if (waiting !== undefined) {
      this.#cancelWaiter(waiting, canceledError(sessionID));
      return;
    }
    this.release(sessionID);
  }

  dispose(): void {
    if (this.#disposed) return;
    this.#disposed = true;

    for (const waiter of this.#waitingBySession.values()) {
      waiter.canceled = true;
      waiter.reject(disposedError(waiter.sessionID));
    }
    this.#waitingBySession.clear();
    this.#heldBySession.clear();
    this.#buckets.clear();
  }

  #getBucket(resolved: ResolvedInferenceBucket): BucketState {
    const existing = this.#buckets.get(resolved.key);
    if (existing !== undefined) return existing;
    const created: BucketState = { limit: resolved.limit, active: 0, queue: [] };
    this.#buckets.set(resolved.key, created);
    return created;
  }

  #cancelWaiter(waiter: Waiter, error: Error): void {
    if (waiter.canceled) return;
    waiter.canceled = true;
    this.#waitingBySession.delete(waiter.sessionID);
    waiter.reject(error);
  }

  #promote(bucketKey: string, bucket: BucketState): void {
    while (bucket.active < bucket.limit) {
      const waiter = bucket.queue.shift();
      if (waiter === undefined) break;
      if (waiter.canceled) continue;
      if (this.#waitingBySession.get(waiter.sessionID) !== waiter) continue;

      this.#waitingBySession.delete(waiter.sessionID);
      this.#heldBySession.set(waiter.sessionID, bucketKey);
      bucket.active += 1;
      waiter.resolve();
    }

    if (bucket.active === 0 && bucket.queue.length === 0) this.#buckets.delete(bucketKey);
  }
}
