import assert from "node:assert/strict";
import { readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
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
