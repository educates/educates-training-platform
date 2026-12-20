import assert from "node:assert/strict";
import { test } from "node:test";
import { luminance } from "./color-mode-probes.mjs";

test("luminance runs from black to white, and a transparent colour has none", () => {
  assert.equal(luminance("rgb(0, 0, 0)"), 0);
  assert.equal(luminance("rgb(255, 255, 255)"), 1);
  assert.ok(Math.abs(luminance("rgb(13, 17, 23)") - 0.0058) < 0.0005);
  assert.ok(Number.isNaN(luminance("rgba(0, 0, 0, 0)")));
  assert.ok(Number.isNaN(luminance("transparent")));
});

test("luminance reads the color(srgb ...) form Chrome gives a color-mix() colour", () => {
  assert.equal(luminance("color(srgb 1 1 1)"), 1);
  assert.equal(luminance("color(srgb 0 0 0 / 0.5)"), 0);
  assert.ok(Math.abs(luminance("color(srgb 0.137255 0.0933333 0.255686)") - luminance("rgb(35, 23.8, 65.2)")) < 0.0001);
  assert.ok(luminance("color(srgb 0.159137 0.141333 0.0962353)") < 0.2);
  assert.ok(Number.isNaN(luminance("color(srgb 0 0 0 / 0)")));
  assert.ok(Number.isNaN(luminance("color(display-p3 1 1 1)")));
});
