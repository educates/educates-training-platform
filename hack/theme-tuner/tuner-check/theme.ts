// The Theme the check opens the tuner on. It has every file a page asks for, so
// that a request which fails is a mistake, and a value of each kind the check
// edits.

import { readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Mode } from "../lib/color-modes.ts";

export const accent = "--educates-color-accent";
// Bootstrap's triplet, which the tuner moves with the accent.
export const accentTriplet = "--bs-primary-rgb";
export const onAccent = "--educates-color-on-accent";
export const header = "--educates-color-header";
export const terminalRed = "--educates-terminal-red";
export const terminalBackground = "--educates-terminal-background";

type Values = Record<Mode, Record<string, string>>;

// What each stylesheet has, and what that of the dashboard has besides.
export const shared: Values = {
  light: {
    [accent]: "#7a1fa2",
    [accentTriplet]: "122, 31, 162",
    [onAccent]: "#ffffff",
    [header]: `color-mix(in srgb, var(${accent}) 60%, black)`,
  },
  dark: {
    [accent]: "#d7a6ea",
    [accentTriplet]: "215, 166, 234",
    [onAccent]: "#1a1a1a",
    [header]: `color-mix(in srgb, var(${accent}) 40%, black)`,
  },
};
export const terminal: Values = {
  light: { [terminalBackground]: "#fdf6e3", [terminalRed]: "#a3201d" },
  dark: { [terminalBackground]: "#1b1f24", [terminalRed]: "#ff9a94" },
};

const rule = (selector: string, values: Record<string, string>) =>
  `${selector} {\n${Object.entries(values)
    .map(([name, value]) => `    ${name}: ${value};\n`)
    .join("")}}\n`;

const stylesheet = (...values: Values[]) =>
  [
    rule(":root", Object.assign({ "--educates-color-modes": "light dark" }, ...values.map(({ light }) => light))),
    rule('[data-bs-theme="dark"]', Object.assign({}, ...values.map(({ dark }) => dark))),
  ].join("\n");

const files: Record<string, string> = {
  "training-portal.css": stylesheet(shared),
  "training-portal.html": "",
  "training-portal.js": "",
  "workshop-dashboard.css": stylesheet(shared, terminal),
  "workshop-dashboard.html": "",
  "workshop-dashboard.js": "",
  "workshop-finished.html": "",
  "workshop-instructions.css": stylesheet(shared),
  "workshop-instructions.html": "",
  "workshop-instructions.js": "",
  // The dialog this is shown in is only there for a Theme which has it.
  "workshop-started.html": "<p>Welcome to the workshop.</p>\n",
};

// Has the directory hold the Theme alone, as it was at first.
export async function writeTheme(directory: string): Promise<void> {
  for (const name of await readdir(directory)) await rm(join(directory, name), { recursive: true });
  for (const [name, content] of Object.entries(files)) await writeFile(join(directory, name), content);
}

// The files it holds, by their names.
export async function readThemeFiles(directory: string): Promise<Record<string, string>> {
  const names = (await readdir(directory)).sort();
  const read = names.map(async (name) => [name, await readFile(join(directory, name), "utf8")] as const);
  return Object.fromEntries(await Promise.all(read));
}

// Changes the stylesheets, as a person does who edits them by hand.
export async function writeToTheme(directory: string, change: (css: string, name: string) => string): Promise<void> {
  for (const [name, content] of Object.entries(await readThemeFiles(directory))) {
    if (name.endsWith(".css")) await writeFile(join(directory, name), change(content, name));
  }
}
