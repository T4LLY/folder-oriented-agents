import { isAbsolute, win32 } from "node:path";

import { FolderOrientedAgentsError } from "../errors.js";

const DEFAULT_PRESET = "default";
const TOP_LEVEL_KEYS = new Set(["preset", "parallel"]);
const PARALLEL_KEYS = new Set(["default", "providers"]);
const PROVIDER_KEYS = new Set(["default", "models"]);

export interface ProviderParallelPolicy {
  readonly default?: number;
  readonly models?: Readonly<Record<string, number>>;
}

export interface ParallelPolicy {
  readonly default: number;
  readonly providers?: Readonly<Record<string, ProviderParallelPolicy>>;
}

export interface FolderOrientedAgentsOptions {
  readonly preset: string;
  readonly parallel?: ParallelPolicy;
}

function fail(message: string): never {
  throw new FolderOrientedAgentsError(message);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function assertKnownKeys(value: Record<string, unknown>, allowed: ReadonlySet<string>, context: string): void {
  for (const key of Object.keys(value)) {
    if (!allowed.has(key)) fail(`${context} contains unknown field: ${key}`);
  }
}

function parsePositiveSafeInteger(value: unknown, context: string): number {
  if (!Number.isSafeInteger(value) || (value as number) <= 0) {
    fail(`${context} must be a positive safe integer`);
  }
  return value as number;
}

function parseNonEmptyKey(value: string, context: string): string {
  if (value.length === 0) fail(`${context} must be non-empty`);
  return value;
}

export function parsePreset(value: unknown): string {
  if (value === undefined) return DEFAULT_PRESET;
  if (typeof value !== "string" || value.length === 0) fail("preset must be a non-empty string");
  if (value === "." || value === "..") fail("preset must be a direct-child directory name");
  if (value.includes("/") || value.includes("\\") || value.includes("\0") || isAbsolute(value) || win32.isAbsolute(value) || /^[A-Za-z]:/.test(value)) {
    fail("preset must be a direct-child directory name");
  }
  return value;
}

function parseProviderPolicy(value: unknown, providerID: string): ProviderParallelPolicy {
  if (!isPlainObject(value)) fail(`parallel.providers.${providerID} must be an object`);
  assertKnownKeys(value, PROVIDER_KEYS, `parallel.providers.${providerID}`);

  const result: { default?: number; models?: Readonly<Record<string, number>> } = {};

  if (value.default !== undefined) {
    result.default = parsePositiveSafeInteger(value.default, `parallel.providers.${providerID}.default`);
  }

  if (value.models !== undefined) {
    if (!isPlainObject(value.models)) fail(`parallel.providers.${providerID}.models must be an object`);
    const models = Object.fromEntries(
      Object.entries(value.models).map(([modelID, limit]) => {
        parseNonEmptyKey(modelID, `parallel.providers.${providerID}.models key`);
        return [
          modelID,
          parsePositiveSafeInteger(limit, `parallel.providers.${providerID}.models.${modelID}`),
        ];
      }),
    );
    result.models = Object.freeze(models);
  }

  return Object.freeze(result);
}

function parseParallel(value: unknown): ParallelPolicy | undefined {
  if (value === undefined) return undefined;
  if (!isPlainObject(value)) fail("parallel must be an object");
  assertKnownKeys(value, PARALLEL_KEYS, "parallel");

  if (value.default === undefined) fail("parallel.default is required when parallel is configured");
  const globalDefault = parsePositiveSafeInteger(value.default, "parallel.default");

  const result: { default: number; providers?: Readonly<Record<string, ProviderParallelPolicy>> } = {
    default: globalDefault,
  };

  if (value.providers !== undefined) {
    if (!isPlainObject(value.providers)) fail("parallel.providers must be an object");
    const providers = Object.fromEntries(
      Object.entries(value.providers).map(([providerID, providerPolicy]) => {
        parseNonEmptyKey(providerID, "parallel.providers key");
        return [providerID, parseProviderPolicy(providerPolicy, providerID)];
      }),
    );
    result.providers = Object.freeze(providers);
  }

  return Object.freeze(result);
}

export function parsePluginOptions(options: unknown): FolderOrientedAgentsOptions {
  if (options === undefined) return Object.freeze({ preset: DEFAULT_PRESET });
  if (!isPlainObject(options)) fail("plugin options must be an object");
  assertKnownKeys(options, TOP_LEVEL_KEYS, "plugin options");

  const preset = parsePreset(options.preset);
  const parallel = parseParallel(options.parallel);

  return Object.freeze({
    preset,
    ...(parallel === undefined ? {} : { parallel }),
  });
}
