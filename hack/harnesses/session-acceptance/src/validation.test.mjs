import assert from "node:assert/strict";
import { test } from "node:test";
import { isPlainObject, readPageSlug, readRegularExpression } from "./validation.mjs";

test("a mapping is a plain object, and null, a list or a scalar is not", () => {
  assert.equal(isPlainObject({}), true);
  assert.equal(isPlainObject({ url: "http://x/" }), true);
  for (const value of [null, undefined, [], ["a"], "text", 7, true]) assert.equal(isPlainObject(value), false);
});

test("a regular expression is compiled from its text", () => {
  const pattern = readRegularExpression("^vcluster version \\d+$", "expectTerminalLines[0]");
  assert.ok(pattern.test("vcluster version 38"));
});

test("text that doesn't compile, or no text at all, is refused naming where it was", () => {
  assert.throws(() => readRegularExpression("(unclosed", "ignoreTerminalLines[1]"), /^Error: ignoreTerminalLines\[1\] is not a regular expression: .*unclosed/);
  assert.throws(() => readRegularExpression(7, "ignoreTerminalLines[0]"), /^Error: ignoreTerminalLines\[0\] is not a regular expression: 7$/);
});

test("a page slug is any text, and an empty or missing one is refused naming where it was", () => {
  assert.equal(readPageSlug("08-push", "probes[0].after"), "08-push");
  assert.throws(() => readPageSlug("", "probes[0].after"), /^Error: probes\[0\]\.after must be the slug of an instruction page, not ""$/);
  assert.throws(() => readPageSlug(undefined, "expectTerminalLines[2].after"), /^Error: expectTerminalLines\[2\]\.after must be the slug of an instruction page, not undefined$/);
});
