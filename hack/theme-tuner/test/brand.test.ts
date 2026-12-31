import assert from "node:assert/strict";
import { test } from "node:test";
import { themeTuner } from "./command-line.ts";
import { serveSite } from "./site-server.ts";

// Where a candidate was found, as `brand` gives it.
interface Location {
  url: string;
  where: string;
  property?: string;
  via?: string;
}

interface Color {
  role: string;
  value: string;
  count: number;
  found: Location[];
}

// What `brand` prints.
interface Brand {
  url: string;
  page: { url: string; status?: number; textLength?: number };
  refusal: { kind: string; reason: string } | null;
  colors: Color[];
}

// Runs `brand` on `args`, and returns what it prints, once its exit code is
// seen to be 0, as it is whatever the page answered.
async function brandOf(...args: string[]): Promise<Brand> {
  const run = await themeTuner("brand", ...args);
  assert.equal(run.stderr, "");
  assert.equal(run.code, 0);
  return JSON.parse(run.stdout) as Brand;
}

// The role, value and count of each colour, leaving out where it was found.
function roles(colors: Color[]): string[] {
  return colors.map(({ role, value, count }) => `${role} ${value} ${count}`);
}

test("a site's colours are listed by the role they play, with how often each plays it", async (t) => {
  const site = await serveSite(t, "corporate");
  const brand = await brandOf(`${site.origin}/`);
  assert.equal(brand.refusal, null);
  assert.deepEqual(roles(brand.colors), [
    "theme-color #0f766e 2",
    // A custom property counts as often as the styles use it.
    "custom-property #0f766e 4",
    "custom-property #134e4a 2",
    "custom-property #fafaf9 2",
    "custom-property #1c1917 1",
    "custom-property #ff0000 0",
    "button #0f766e 2",
    "button #134e4a 1",
    "link #0f766e 1",
    "link #134e4a 1",
    "header #ffffff 1",
    "background #fafaf9 3",
  ]);
});

test("each colour says where it was found, and through which custom property", async (t) => {
  const site = await serveSite(t, "corporate");
  const { colors } = await brandOf(`${site.origin}/`);
  const css = `${site.origin}/css/main.css`;
  const found = (role: string, value: string) =>
    colors.find((color) => color.role === role && color.value === value)?.found;

  assert.deepEqual(found("theme-color", "#0f766e"), [
    { url: `${site.origin}/`, where: 'meta name="theme-color"' },
    { url: `${site.origin}/site.webmanifest`, where: "theme_color" },
  ]);
  assert.deepEqual(found("custom-property", "#0f766e"), [{ url: css, where: ":root", property: "--ov-teal-700" }]);
  assert.deepEqual(found("button", "#0f766e"), [
    { url: css, where: ".btn-primary", property: "background-color", via: "--ov-teal-700" },
    { url: css, where: ".btn-primary", property: "border", via: "--ov-teal-700" },
  ]);
  assert.deepEqual(found("header", "#ffffff"), [{ url: css, where: ".site-header", property: "background-color" }]);
  assert.deepEqual(found("background", "#fafaf9"), [
    { url: css, where: "html", property: "background-color", via: "--ov-sand-50" },
    { url: css, where: "body", property: "background", via: "--ov-sand-50" },
    { url: `${site.origin}/site.webmanifest`, where: "background_color" },
  ]);
});

test("only the colours a screen shows in the light scheme are listed, those in the page itself included", async (t) => {
  const site = await serveSite(t, "two-modes");
  const { colors } = await brandOf(`${site.origin}/`);
  assert.deepEqual(roles(colors), [
    "theme-color #1d4ed8 2",
    "custom-property #1d4ed8 2",
    "button #1d4ed8 1",
    "link #1d4ed8 1",
    "header #f1f5f9 1",
    "header #e0e7ff 1",
    "background #ffffff 1",
  ]);
  assert.deepEqual(colors.find(({ role }) => role === "button")?.found, [
    { url: `${site.origin}/`, where: "style attribute of button", property: "background-color", via: "--brand" },
  ]);
  assert.deepEqual(colors.find(({ value }) => value === "#f1f5f9")?.found, [
    { url: `${site.origin}/styles/site.css`, where: "body > header", property: "background" },
  ]);
});

test("a colour is read in any of the ways CSS writes one, and left out when it isn't opaque", async (t) => {
  const site = await serveSite(t, "color-notations");
  const { colors } = await brandOf(`${site.origin}/`);
  const read = colors.flatMap(({ value, found }) => found.map(({ where }) => [where, value]));
  assert.deepEqual(Object.fromEntries(read.sort()), {
    ".btn-hex-3": "#0099ff",
    ".btn-hex-4": "#0099ff",
    ".btn-hex-6": "#0099ff",
    ".btn-hex-8": "#0099ff",
    ".btn-hsl-commas": "#008000",
    ".btn-hsl-degrees": "#663399",
    ".btn-hsl-gradians": "#00ffff",
    ".btn-hsl-radians": "#00ffff",
    ".btn-hsl-turns": "#00ffff",
    ".btn-hwb": "#993333",
    ".btn-name": "#663399",
    ".btn-oklab": "#008000",
    ".btn-oklch": "#008000",
    ".btn-rgb-commas": "#2e8b57",
    ".btn-rgb-percentages": "#ff0033",
    ".btn-rgb-spaces": "#2e8b57",
  });
});
