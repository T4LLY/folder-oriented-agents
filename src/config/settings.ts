import { FolderOrientedAgentsError } from "../errors.js";

const TOP_LEVEL_KEYS = new Set([
  "model",
  "variant",
  "temperature",
  "top_p",
  "mode",
  "hidden",
  "color",
  "steps",
  "options",
  "permission",
]);

const MODES = new Set(["primary", "subagent", "all"]);
const THEME_COLORS = new Set(["primary", "secondary", "accent", "success", "warning", "error", "info"]);
const ACTION_ONLY_PERMISSION_KEYS = new Set([
  "todowrite",
  "question",
  "webfetch",
  "websearch",
  "doom_loop",
]);

export type AgentSettings = Readonly<Record<string, unknown>>;

type PermissionAction = "ask" | "allow" | "deny";

function fail(message: string): never {
  throw new FolderOrientedAgentsError(message);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function assertKnownKeys(value: Record<string, unknown>): void {
  for (const key of Object.keys(value)) {
    if (!TOP_LEVEL_KEYS.has(key)) fail(`settings.json contains unknown or forbidden field: ${key}`);
  }
}

function assertNonEmptyString(value: unknown, field: string): asserts value is string {
  if (typeof value !== "string" || value.trim().length === 0) {
    fail(`settings.json ${field} must be a non-empty string`);
  }
}

function assertFiniteNumber(value: unknown, field: string): asserts value is number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    fail(`settings.json ${field} must be a finite number`);
  }
}

function assertPositiveSafeInteger(value: unknown, field: string): asserts value is number {
  if (!Number.isSafeInteger(value) || (value as number) <= 0) {
    fail(`settings.json ${field} must be a positive safe integer`);
  }
}

function isPermissionAction(value: unknown): value is PermissionAction {
  return value === "ask" || value === "allow" || value === "deny";
}

function isPermissionRule(value: unknown): boolean {
  if (isPermissionAction(value)) return true;
  if (!isPlainObject(value)) return false;
  return Object.values(value).every(isPermissionAction);
}

function assertPermission(value: unknown): void {
  if (isPermissionAction(value)) return;
  if (!isPlainObject(value)) {
    fail("settings.json permission must use OpenCode allow/ask/deny rules");
  }
  for (const name of ["task", "subagent"]) {
    if (Object.hasOwn(value, name)) fail(`settings.json permission.${name} is reserved for filesystem topology`);
  }

  for (const [key, rule] of Object.entries(value)) {
    const valid = ACTION_ONLY_PERMISSION_KEYS.has(key) ? isPermissionAction(rule) : isPermissionRule(rule);
    if (!valid) fail(`settings.json permission.${key} must use OpenCode allow/ask/deny rules`);
  }
}

function cloneAndFreezeJson(value: unknown): unknown {
  if (Array.isArray(value)) {
    return Object.freeze(value.map(cloneAndFreezeJson));
  }
  if (isPlainObject(value)) {
    return Object.freeze(
      Object.fromEntries(Object.entries(value).map(([key, item]) => [key, cloneAndFreezeJson(item)])),
    );
  }
  return value;
}

export function parseAgentSettings(value: unknown): AgentSettings {
  if (!isPlainObject(value)) fail("settings.json must contain a JSON object");
  assertKnownKeys(value);

  if (value.model !== undefined) assertNonEmptyString(value.model, "model");
  if (value.variant !== undefined) assertNonEmptyString(value.variant, "variant");
  if (value.temperature !== undefined) assertFiniteNumber(value.temperature, "temperature");
  if (value.top_p !== undefined) assertFiniteNumber(value.top_p, "top_p");

  if (value.mode !== undefined && (typeof value.mode !== "string" || !MODES.has(value.mode))) {
    fail("settings.json mode must be primary, subagent, or all");
  }
  if (value.hidden !== undefined && typeof value.hidden !== "boolean") {
    fail("settings.json hidden must be a boolean");
  }
  if (
    value.color !== undefined &&
    (typeof value.color !== "string" ||
      (!/^#[0-9a-fA-F]{6}$/.test(value.color) && !THEME_COLORS.has(value.color)))
  ) {
    fail("settings.json color is not accepted by the supported OpenCode contract");
  }
  if (value.steps !== undefined) assertPositiveSafeInteger(value.steps, "steps");
  if (value.options !== undefined && !isPlainObject(value.options)) {
    fail("settings.json options must be a plain object");
  }
  if (value.permission !== undefined) assertPermission(value.permission);

  return cloneAndFreezeJson(value) as AgentSettings;
}
