// Opens the tuner on Educates' own defaults in a copy of the checkout, and
// saves changes to them there. No test opens it on the checkout itself.

import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { cp, mkdir, readFile, symlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { TestContext } from "node:test";
import { promisify } from "node:util";
import { checkout, temporaryDirectory, themeTuner } from "./command-line.ts";
import { applied, confirm, diffOf, type Changes, type Diff, type Files } from "./saving.ts";
import { openTuner, type Tuner } from "./tuner.ts";

const gateway = "workshop-images/base-environment/opt/gateway";
const instructionsStatic = "workshop-images/base-environment/opt/eduk8s/etc/themes/educates/static/static";
const defaultTheme = "installer/charts/educates-training-platform/charts/session-manager/files/default-website-theme";

export const dashboard = `${gateway}/src/frontend/styles/educates.css`;
export const instructions = `${instructionsStatic}/styles/educates.css`;
export const portal = "training-portal/src/project/static/styles/project.css";
export const themeDashboard = `${defaultTheme}/workshop-dashboard.css`;
export const themeInstructions = `${defaultTheme}/workshop-instructions.css`;
export const themePortal = `${defaultTheme}/training-portal.css`;

// Bootstrap's stylesheet, which every page loads first.
export const bootstrap = `${instructionsStatic}/libraries/bootstrap/css/bootstrap.min.css`;

export const themesPage = "project-docs/installation-guides/workshop-themes.md";
export const operatorTest = "installer/operator/internal/controller/platform/website_theme_test.go";

// The three stylesheets which hack/check-theme-role-tokens.sh compares.
export const roleStylesheets = [dashboard, instructions, portal];
export const stylesheets = [...roleStylesheets, themeDashboard, themeInstructions, themePortal];

// What the tuner reads of a checkout to open its defaults with the preview of
// the dashboard, and to save them.
const copied = [
  `${gateway}/src`,
  `${gateway}/webfonts`,
  `${gateway}/package.json`,
  bootstrap,
  ...stylesheets,
  themesPage,
];

// Copies what the tuner reads into a temporary directory, with `files` added or
// changed, and returns its path. The gateway's packages are linked, since the
// tuner only reads them.
export async function copiedCheckout(t: TestContext, files: Files = {}): Promise<string> {
  const copy = await temporaryDirectory(t, {});
  for (const path of copied) await cp(join(checkout, path), join(copy, path), { recursive: true });
  await symlink(join(checkout, gateway, "node_modules"), join(copy, gateway, "node_modules"));
  for (const [path, content] of Object.entries(files)) {
    await mkdir(dirname(join(copy, path)), { recursive: true });
    await writeFile(join(copy, path), content);
  }
  return copy;
}

export const openDefaults = (t: TestContext, copy: string, ...args: string[]) =>
  openTuner(t, "--defaults", "--checkout", copy, ...args);

export async function stylesheetsIn(copy: string): Promise<Files> {
  return Object.fromEntries(
    await Promise.all(stylesheets.map(async (path) => [path, await readFile(join(copy, path), "utf8")] as const)),
  );
}

export interface SavedDefaults {
  copy: string;
  tuner: Tuner;
  before: Files;
  after: Files;
  diff: Diff;
  // What the save says there is left to do by hand.
  followUps: string[];
}

// Saves `changes` to the defaults of a copy. It checks what holds for every
// save: the diff writes nothing, what is written is the diff, and the checks of
// the role tokens and of the component map pass on what was written.
export async function saveDefaults(t: TestContext, changes: Changes, files: Files = {}): Promise<SavedDefaults> {
  const copy = await copiedCheckout(t, files);
  const tuner = await openDefaults(t, copy);
  const before = await stylesheetsIn(copy);
  const diff = await diffOf(tuner, changes);
  assert.deepEqual(await stylesheetsIn(copy), before, "the diff wrote something");
  const answer = await confirm(tuner, diff);
  assert.equal(answer.status, 200, answer.text);
  const { written, followUps } = JSON.parse(answer.text);
  const after = await stylesheetsIn(copy);
  const shown = { ...before };
  for (const { file, diff: text } of diff.files) shown[file] = applied(before[file], text);
  assert.deepEqual(after, shown, "what was written isn't the diff");
  assert.deepEqual(written, diff.files.map(({ file }) => file));
  await checkRoleTokens(copy);
  const map = await themeTuner("check-components", "--checkout", copy);
  assert.equal(map.code, 0, map.stdout);
  return { copy, tuner, before, after, diff, followUps };
}

// Runs the check of the role tokens on the stylesheets of a copy. It fails the
// test when they don't agree.
export async function checkRoleTokens(copy: string): Promise<void> {
  const paths = roleStylesheets.map((path) => join(copy, path));
  await promisify(execFile)(join(checkout, "hack/check-theme-role-tokens.sh"), paths);
}

const darkRule = '\n[data-bs-theme="dark"] {\n';

// The declarations of a stylesheet's rules for a mode, from the first of them
// to the end of the file for dark mode, and to the first rule for dark mode for
// light mode.
function partFor(css: string, mode: "light" | "dark"): [from: number, to: number] {
  const dark = css.indexOf(darkRule);
  assert.notEqual(dark, -1, "the stylesheet has no rule for dark mode");
  return mode === "light" ? [0, dark] : [dark, css.length];
}

// The value a stylesheet gives a property in a mode, as it is written.
export function valueIn(css: string, name: string, mode: "light" | "dark"): string {
  const found = new RegExp(`\\s${name}: ([^;]+);`).exec(css.slice(...partFor(css, mode)));
  assert.ok(found, `there is no ${name} for ${mode} mode`);
  return found[1];
}

// The stylesheet with another value for a property in a mode, and nothing else
// changed.
export function withValue(css: string, name: string, mode: "light" | "dark", value: string): string {
  const [from, to] = partFor(css, mode);
  const old = `${name}: ${valueIn(css, name, mode)};`;
  return css.slice(0, from) + css.slice(from, to).replace(old, () => `${name}: ${value};`) + css.slice(to);
}

// The stylesheet with a line added after the one which declares a property in a
// mode, indented as that one is.
export function withLineAfter(css: string, name: string, mode: "light" | "dark", line: string): string {
  const [from, to] = partFor(css, mode);
  const declaration = new RegExp(`(\\n[ \\t]+)${name}: [^;]+;`);
  const part = css.slice(from, to).replace(declaration, (found, start) => `${found}${start}${line}`);
  assert.notEqual(part, css.slice(from, to), `there is no ${name} for ${mode} mode`);
  return css.slice(0, from) + part + css.slice(to);
}
