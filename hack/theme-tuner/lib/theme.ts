// A Theme, as the directory its Secret is made from.

import { readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { UsageError } from "./command.ts";
import type { PageKind } from "./components.ts";
import { readStylesheet, type Declaration, type Stylesheet } from "./stylesheet.ts";

// The stylesheet of a Theme which each kind of page loads.
export const themeStylesheetOf: Record<PageKind, string> = {
  dashboard: "workshop-dashboard.css",
  instructions: "workshop-instructions.css",
  portal: "training-portal.css",
};
export const themeStylesheets = Object.values(themeStylesheetOf);

// Every file a page of Educates asks a Theme for.
export const themeFiles = [
  ...themeStylesheets,
  "training-portal.html",
  "training-portal.js",
  "workshop-dashboard.html",
  "workshop-dashboard.js",
  "workshop-finished.html",
  "workshop-instructions.html",
  "workshop-instructions.js",
  "workshop-started.html",
];

// The icons of the browser tab, which a page links when a Theme holds them, in
// place of Educates' own.
export const themeIcons = ["favicon.ico", "favicon.png", "favicon.svg"];

// The most bytes the values of a Secret can hold together, and how a message
// says so.
export const secretSize = 1024 * 1024;
export const secretLimit = `a Secret holds at most 1 MiB, ${secretSize} bytes`;

export interface Theme {
  // The size in bytes of each file in the directory, by its name.
  sizes: Map<string, number>;
  // What else is in the directory, such as a directory or a symbolic link,
  // which a Secret made from it leaves out.
  leftOut: string[];
  // Each stylesheet, and the text of each HTML and JavaScript file.
  stylesheets: Map<string, Stylesheet>;
  sources: Map<string, string>;
}

// Refuses what is given as a Theme's directory and isn't a directory.
export async function requireThemeDirectory(directory: string): Promise<void> {
  const found = await stat(directory).catch(() => undefined);
  if (!found?.isDirectory()) throw new UsageError(`${directory} is not a directory`);
}

export async function readTheme(directory: string): Promise<Theme> {
  const theme: Theme = { sizes: new Map(), leftOut: [], stylesheets: new Map(), sources: new Map() };
  const entries = await readdir(directory, { withFileTypes: true });
  for (const entry of entries.sort((a, b) => (a.name < b.name ? -1 : 1))) {
    const path = join(directory, entry.name);
    if (!entry.isFile()) {
      theme.leftOut.push(entry.name);
      continue;
    }
    theme.sizes.set(entry.name, (await stat(path)).size);
    if (entry.name.endsWith(".css")) theme.stylesheets.set(entry.name, await readStylesheet(path, entry.name));
    else if (/\.(?:html|js)$/.test(entry.name)) theme.sources.set(entry.name, await readFile(path, "utf8"));
  }
  return theme;
}

// The names of the files the Theme uses: the ones pages ask for, and those
// they refer to, directly or through one another.
export function usedFiles(theme: Theme): Set<string> {
  const used = new Set<string>([...themeFiles, ...themeIcons]);
  // A set also visits what is added to it on the way.
  for (const name of used) {
    for (const referred of referredFiles(theme, name)) used.add(referred);
  }
  return used;
}

function referredFiles(theme: Theme, name: string): string[] {
  const stylesheet = theme.stylesheets.get(name);
  if (stylesheet) {
    const addresses = [
      ...stylesheet.imports.map(({ url }) => url),
      ...stylesheet.declarations.flatMap(({ urls }) => urls.map((url) => url.name)),
    ];
    return addresses.map(themeFile).filter((file) => file !== undefined);
  }
  // A script can put an address together from its parts, so a file counts as
  // referred to wherever its name stands in HTML or JavaScript.
  const source = theme.sources.get(name);
  if (source === undefined) return [];
  return [...theme.sizes.keys()].filter((file) =>
    new RegExp(`(?<![\\w.-])${file.replace(/\W/g, "\\$&")}(?![\\w-])`).test(source),
  );
}

// The declarations a page takes from one of the Theme's stylesheets, in the
// order they apply: those of the stylesheets it imports, and then its own. An
// import with conditions applies only at times, or in a layer, which yields to
// Educates' own rules, so it counts as an at-rule around what it imports.
export function pageDeclarations(theme: Theme, name: string, importedBy: string[] = []): Declaration[] {
  const stylesheet = theme.stylesheets.get(name);
  if (!stylesheet || importedBy.includes(name)) return [];
  const imported = stylesheet.imports
    .filter(({ ignored }) => !ignored)
    .flatMap(({ url, conditions }) => {
      const declarations = pageDeclarations(theme, themeFile(url) ?? "", [...importedBy, name]);
      return conditions === "" ? declarations : declarations.map((each) => inside(`@import ${conditions}`, each));
    });
  return [...imported, ...stylesheet.declarations];
}

// The declaration with an at-rule around those its rule is already in.
function inside(atRule: string, declaration: Declaration): Declaration {
  const { rule } = declaration;
  return { ...declaration, rule: { ...rule, atRules: [atRule, ...rule.atRules] } };
}

// The address the files of a Theme are served under in a workshop session. The
// instructions load them under /workshop/content/static/theme/, and the
// training portal serves them under /static/workshops/theme/.
const servedAt = new URL("http://localhost/static/theme/");

// The name of the Theme's file an address in one of its stylesheets refers to,
// or undefined for an address elsewhere.
export function themeFile(address: string): string | undefined {
  if (!URL.canParse(address, servedAt)) return undefined;
  const { origin, pathname } = new URL(address, servedAt);
  const name = /^\/(?:static|workshop\/content\/static|static\/workshops)\/theme\/(.+)$/.exec(pathname)?.[1];
  if (origin !== servedAt.origin || name === undefined) return undefined;
  try {
    return decodeURIComponent(name);
  } catch {
    return name;
  }
}
