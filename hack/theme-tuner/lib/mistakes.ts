// The mistakes which break a Theme, each found by a rule of its own.

import { rootProperties } from "./cascade.ts";
import { bootstrap, defaultDashboardTheme, stylesheets as ownStylesheets } from "./checkout.ts";
import { colorModesProperty, declaredModes, modeOf, type Mode } from "./color-modes.ts";
import { resolvedValue } from "./contrast.ts";
import type { Declaration, Location, Stylesheet } from "./stylesheet.ts";
import { isTerminalColor, isTerminalFontSize } from "./terminal-values.ts";
import { pageDeclarations, secretSize, stylesheetOf, themeStylesheets, usedFiles, type Theme } from "./theme.ts";
import type { Tokens } from "./tokens.ts";

export interface Mistake {
  rule: string;
  // The file it is in, by its name in the Theme's directory, and its line, or
  // null where it has none.
  file: string | null;
  line: number | null;
  message: string;
}

// The mistakes in a Theme, in the order of its files and their lines, with
// those of the Theme as a whole last.
export function mistakesIn(theme: Theme, tokens: Tokens): Mistake[] {
  const pages = themeStylesheets.map((file) => ({ file, declarations: pageDeclarations(theme, file) }));
  const dashboard = [...tokens.styles.dashboard, ...pageDeclarations(theme, stylesheetOf.dashboard)];
  const modes = offeredModes(pages);
  const found = [
    ...unknownTokens(theme.stylesheets.values(), tokens),
    ...[...theme.stylesheets.keys()].flatMap((file) => [
      ...terminalValues(file, dashboard, pageDeclarations(theme, file), modes, tokens),
    ]),
    ...lateImports(theme),
    ...differingModes(pages),
    ...missingDarkValues(pages, tokens),
    ...strayFiles(theme),
  ];
  // A stylesheet that several pages import has its mistakes found for each.
  const distinct = [...new Map(found.map((mistake) => [JSON.stringify(mistake), mistake])).values()];
  return [...distinct.sort(byPlace), ...tooBig(theme)];
}

// The mistakes in the values which Educates' own stylesheets give the theme
// tokens. Each stylesheet is named by its path in the checkout.
export function valueMistakes(stylesheets: Iterable<Stylesheet>, tokens: Tokens): Mistake[] {
  const sheets = [...stylesheets];
  const dashboard = [bootstrap, ownStylesheets.dashboard, defaultDashboardTheme].flatMap(
    (path) => sheets.find(({ file }) => file === path)?.declarations ?? [],
  );
  return [
    ...unknownTokens(sheets, tokens),
    ...sheets.flatMap(({ file, declarations }) => [
      ...terminalValues(file, dashboard, declarations, ["light", "dark"], tokens),
    ]),
  ];
}

function byPlace(a: Mistake, b: Mistake): number {
  if (a.file === b.file) return (a.line ?? 0) - (b.line ?? 0);
  return String(a.file) < String(b.file) ? -1 : 1;
}

// What a page takes from the Theme's stylesheet it loads.
interface Page {
  file: string;
  declarations: Declaration[];
}

function at({ file, line }: Location, rule: string, message: string): Mistake {
  return { rule, file, line, message };
}

// A property under Educates' prefix that isn't a token changes nothing, and a
// rule reading one gets no value.
function* unknownTokens(stylesheets: Iterable<Stylesheet>, tokens: Tokens): Generator<Mistake> {
  const isUnknown = (name: string) =>
    name.startsWith("--educates-") && name !== colorModesProperty && !tokens.has(name);
  for (const { declarations } of stylesheets) {
    for (const declaration of declarations) {
      for (const place of [declaration, ...declaration.reads].filter(({ name }) => isUnknown(name))) {
        yield at(place, "unknown-token", `${place.name} isn't one of Educates' theme tokens`);
      }
    }
  }
}

// What each terminal token takes, and which values are that.
const terminalKinds = {
  color: {
    isRead: isTerminalColor,
    wanted: "a colour written as the terminals need it, such as #fdf6e3 or rgba(9, 105, 218, 0.2)",
  },
  "font-size": { isRead: isTerminalFontSize, wanted: "a size in pixels, such as 14px" },
};

// The terminals ignore a value they can't read, and keep their own default. A
// blank value, or a keyword which clears the property, leaves it unset.
//
// They get a value once the web browser has replaced each var() in it, so one is
// judged by what it resolves to, in each of the modes in which the page has it.
// The terminals are on the dashboard alone, so that page's declarations resolve
// it, followed by the file's own where the dashboard doesn't load the file.
function* terminalValues(
  file: string,
  dashboard: Declaration[],
  declarations: Declaration[],
  modes: Mode[],
  tokens: Tokens,
): Generator<Mistake> {
  const isLoaded = dashboard.some((declaration) => declaration.file === file);
  const page = isLoaded ? dashboard : [...dashboard, ...declarations];
  for (const declaration of page.filter((declaration) => declaration.file === file)) {
    const { name, value, reads, ignored } = declaration;
    const { terminal } = tokens.get(name) ?? {};
    if (!terminal || /^(?:initial|inherit|unset|revert|revert-layer)?$/i.test(value)) continue;
    const { isRead, wanted } = terminalKinds[terminal];
    if (reads.length === 0 || ignored) {
      if (ignored || !isRead(value)) yield at(declaration, "terminal-value", `${name} is ${value}, which isn't ${wanted}`);
      continue;
    }
    const failing = Map.groupBy(modes, (mode) => {
      const properties = rootProperties(page, mode, declaration.rule);
      // The page has another value for the token in this mode.
      if (properties.get(name) !== declaration) return undefined;
      const resolved = resolvedValue(name, (name) => properties.get(name)?.value);
      if ("unset" in resolved) return `nothing, since ${resolved.unset}`;
      if (resolved.value === "") return "nothing";
      return isRead(resolved.value) ? undefined : `${resolved.value}, and that isn't ${wanted}`;
    });
    for (const [result, inModes] of failing) {
      if (result === undefined) continue;
      const message = `${name} is ${value}, which in ${inModes.join(" and ")} mode resolves to ${result}`;
      yield at(declaration, "terminal-value", message);
    }
  }
}

// The modes which any page of the Theme offers.
function offeredModes(pages: Page[]): Mode[] {
  const declared = pages.flatMap(({ declarations }) => declaredModes(declarations)?.modes ?? []);
  return declared.length === 0 ? ["light"] : (["light", "dark"] as const).filter((mode) => declared.includes(mode));
}

// A rule of the Theme on :root comes after Educates' dark values, so a colour
// it sets there alone keeps its light value in dark mode. Each page loads one
// stylesheet, so the dark value has to be in the same one.
function* missingDarkValues(pages: Page[], tokens: Tokens): Generator<Mistake> {
  if (!pages.some(({ declarations }) => declaredModes(declarations)?.modes.length === 2)) return;
  for (const { declarations } of pages) {
    const colors = declarations.filter(({ name, ignored }) => tokens.get(name)?.color && !ignored);
    const dark = new Set(colors.filter(({ rule }) => modeOf(rule) === "dark").map(({ name }) => name));
    const light = new Map(
      colors.filter(({ rule }) => modeOf(rule) === "light").map((declaration) => [declaration.name, declaration]),
    );
    for (const [name, declaration] of light) {
      if (dark.has(name)) continue;
      yield at(
        declaration,
        "missing-dark",
        `${name} has no dark value, so dark mode keeps this light one: give it one under [data-bs-theme="dark"]`,
      );
    }
  }
}

// A web browser ignores an @import which follows another rule.
function* lateImports(theme: Theme): Generator<Mistake> {
  for (const { imports } of theme.stylesheets.values()) {
    for (const place of imports.filter(({ ignored }) => ignored)) {
      const message = `the import of ${place.url} follows another rule, so web browsers ignore it: move it to the top`;
      yield at(place, "late-import", message);
    }
  }
}

// Each page reads the modes from the stylesheet it loads, so the stylesheets
// have to declare the same ones. The modes most of them declare are taken for
// the ones meant.
function* differingModes(pages: Page[]): Generator<Mistake> {
  const declared = pages.flatMap(({ file, declarations }) => {
    const found = declaredModes(declarations);
    return found ? [{ file, modes: found.modes.join(" "), declaration: found.declaration }] : [];
  });
  const count = (modes: string) => declared.filter((other) => other.modes === modes).length;
  const [meant] = declared.toSorted((a, b) => count(b.modes) - count(a.modes));
  if (!meant) return;
  for (const { file } of pages) {
    const own = declared.find((other) => other.file === file);
    if (!own) {
      const others = `${meant.file} declares ${meant.modes}`;
      const message = `there is no --educates-color-modes here, so its pages are light only, and ${others}`;
      yield { rule: "color-modes", file, line: null, message };
    } else if (own.modes !== meant.modes) {
      const message = `--educates-color-modes is ${own.modes} here, and ${meant.modes} in ${meant.file}`;
      yield at(own.declaration, "color-modes", message);
    }
  }
}

// A Secret made from the Theme's directory takes every file in it, and nothing
// else that is there.
function* strayFiles(theme: Theme): Generator<Mistake> {
  const used = usedFiles(theme);
  for (const file of theme.sizes.keys()) {
    if (used.has(file)) continue;
    const message = "this isn't a file of a Theme, and the Theme doesn't refer to it";
    yield { rule: "stray-file", file, line: null, message };
  }
  for (const file of theme.leftOut) {
    const message = "this isn't a regular file, so a Secret made from the directory leaves it out";
    yield { rule: "stray-file", file, line: null, message };
  }
}

function* tooBig(theme: Theme): Generator<Mistake> {
  const size = [...theme.sizes.values()].reduce((sum, size) => sum + size, 0);
  if (size <= secretSize) return;
  const message = `the files hold ${size} bytes together, and a Secret holds at most 1 MiB, ${secretSize} bytes`;
  yield { rule: "too-big", file: null, line: null, message };
}
