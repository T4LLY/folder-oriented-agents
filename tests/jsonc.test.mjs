import assert from "node:assert/strict";
import test from "node:test";

import { parseJsonc } from "../dist/config/jsonc.js";

test("parses JSONC comments and trailing commas without changing string contents", () => {
  const value = parseJsonc(`{
    // line comment
    "url": "https://example.com/a//b",
    "markers": "/* keep */ ,}",
    "nested": {
      "enabled": true, /* block comment */
    },
    "items": [1, 2,],
  }`);

  assert.deepEqual(value, {
    url: "https://example.com/a//b",
    markers: "/* keep */ ,}",
    nested: { enabled: true },
    items: [1, 2],
  });
});

test("rejects unterminated block comments", () => {
  assert.throws(() => parseJsonc('{"enabled": true /* unterminated'), /Unterminated block comment/);
});

test("keeps non-JSONC syntax invalid", () => {
  assert.throws(() => parseJsonc("{'enabled': true}"), SyntaxError);
});
