import assert from "node:assert/strict";
import { readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { contrast, oklch } from "./colors.ts";
import { temporaryDirectory, themeTuner } from "./command-line.ts";

// The files the workshop themes page lists for a Theme.
const themeFiles = [
  "training-portal.css",
  "training-portal.html",
  "training-portal.js",
  "workshop-dashboard.css",
  "workshop-dashboard.html",
  "workshop-dashboard.js",
  "workshop-finished.html",
  "workshop-instructions.css",
  "workshop-instructions.html",
  "workshop-instructions.js",
  "workshop-started.html",
];
const stylesheets = themeFiles.filter((name) => name.endsWith(".css"));

type Values = Record<string, string>;

// The values a stylesheet gives on :root and for dark mode.
function valuesIn(stylesheet: string): { light: Values; dark: Values } {
  const block = (selector: string): Values => {
    const start = stylesheet.indexOf(`${selector} {`);
    assert.notEqual(start, -1, `no ${selector} in ${stylesheet}`);
    const body = stylesheet.slice(stylesheet.indexOf("{", start) + 1, stylesheet.indexOf("}", start));
    return Object.fromEntries([...body.matchAll(/(--[\w-]+): ([^;]+);/g)].map(([, name, value]) => [name, value]));
  };
  return { light: block(":root"), dark: block('[data-bs-theme="dark"]') };
}

// Drafts a Theme into a directory which doesn't exist yet, and returns its path.
async function drafted(t: TestContext, ...options: string[]): Promise<string> {
  const directory = join(await temporaryDirectory(t, {}), "theme");
  const run = await themeTuner("draft", ...options, directory);
  assert.equal(run.stderr, "");
  assert.equal(run.code, 0);
  return directory;
}

test("a brand colour alone gives a whole Theme for light and dark, which passes the check", async (t) => {
  const directory = await drafted(t, "--brand-color", "#0f766e");
  assert.deepEqual((await readdir(directory)).sort(), themeFiles);
  for (const name of themeFiles.filter((name) => !name.endsWith(".css"))) {
    assert.equal((await stat(join(directory, name))).size, 0, name);
  }
  for (const name of stylesheets) {
    const { light } = valuesIn(await readFile(join(directory, name), "utf8"));
    assert.equal(light["--educates-color-modes"], "light dark", name);
    assert.equal(light["--educates-color-accent"], "#0f766e", name);
  }
  const check = await themeTuner("check", "--json", directory);
  assert.deepEqual(JSON.parse(check.stdout).mistakes, []);
  assert.equal(check.code, 0);
});

// The values which a Theme drafted with these options gives the tokens, in each
// mode.
async function draftedValues(t: TestContext, ...options: string[]): Promise<{ light: Values; dark: Values }> {
  return valuesIn(await readFile(join(await drafted(t, ...options), "workshop-dashboard.css"), "utf8"));
}

// Educates' own dark text.
const ink = "#1c1c1c";

for (const { color, text, reads } of [
  { color: "#0f766e", text: "#ffffff", reads: "white" },
  { color: "#1a1f36", text: "#ffffff", reads: "white" },
  { color: "#f97316", text: ink, reads: "dark" },
  { color: "#ffff00", text: ink, reads: "dark" },
]) {
  test(`a brand colour of ${color} is kept as it is in light mode, since ${reads} text reads well on it`, async (t) => {
    const { light } = await draftedValues(t, "--brand-color", color);
    assert.equal(light["--educates-color-accent"], color);
    assert.equal(light["--educates-color-on-accent"], text);
  });
}

// The accents are those another implementation of OKLCH gives.
for (const { color, accent, text } of [
  { color: "#777777", accent: "#767676", text: "#ffffff" },
  { color: "#808080", accent: "#848484", text: ink },
  { color: "#7a7f87", accent: "#7e848c", text: ink },
]) {
  test(`a brand colour of ${color} moves to ${accent} in light mode, only as far as its text needs`, async (t) => {
    const { light } = await draftedValues(t, "--brand-color", color);
    assert.equal(light["--educates-color-on-accent"], text);
    assert.equal(light["--educates-color-accent"], accent);
    assert.ok(contrast(accent, text) >= 4.5);
  });
}

test("a brand colour which has to move keeps its hue", async (t) => {
  const { light } = await draftedValues(t, "--brand-color", "#ff0000");
  const [given, used] = ["#ff0000", light["--educates-color-accent"]].map(oklch);
  assert.ok(contrast(light["--educates-color-accent"], light["--educates-color-on-accent"]) >= 4.5);
  assert.ok(contrast(light["--educates-color-accent"], light["--educates-color-on-accent"]) < 4.6);
  assert.ok(Math.abs(used.hue - given.hue) < 1, `${used.hue} against ${given.hue}`);
  assert.ok(used.lightness > given.lightness);
  assert.ok(used.chroma <= given.chroma);
});
