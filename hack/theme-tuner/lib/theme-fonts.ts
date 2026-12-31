// The fonts a Theme serves itself: the stylesheet with the rules which load
// them, and the import of it in each of the Theme's own stylesheets.

import { fontFaceOf } from "../brand/font.ts";
import { parseStylesheet, type Rule, type Stylesheet } from "./stylesheet.ts";
import { secretSize, themeFile, themeStylesheets, type Theme } from "./theme.ts";

// The stylesheet which holds the rules.
export const fontStylesheet = "fonts.css";

// A font file to add to a Theme.
export interface NewFont {
  // Its name, and the lowest and highest weight it covers.
  name: string;
  weights: [number, number];
  contents: Buffer;
}

// A rule which loads a font.
interface FontRule {
  // The Theme's files it loads the font from, by their names.
  files: string[];
  weights: [number, number];
  rule: Rule;
}

// The weights of the family `family` the Theme already serves from its own
// files, each as the lowest and highest one a file covers.
export function servedWeights(theme: Theme, family: string): [number, number][] {
  return fontRules(stylesheetOf(theme, fontStylesheet), family)
    .filter(({ files }) => files.some((file) => theme.sizes.has(file)))
    .map(({ weights }) => weights);
}

// What each file which has to change will hold for the Theme to serve `fonts`
// as the family `family`. It throws when a file which isn't one of the
// family's is in the way, or a Secret couldn't hold them all.
export function withFonts(theme: Theme, family: string, fonts: NewFont[]): Map<string, Buffer> {
  const changes = new Map(fonts.map(({ name, contents }) => [name, contents]));
  const rules = stylesheetOf(theme, fontStylesheet);
  if (fonts.length > 0) changes.set(fontStylesheet, withFontRules(rules, family, fonts));
  for (const name of themeStylesheets) {
    const stylesheet = stylesheetOf(theme, name);
    if (!importsFonts(stylesheet)) changes.set(name, withFontImport(stylesheet));
  }

  refuseOverwriting(theme, changes, fontRules(rules, family).flatMap(({ files }) => files));
  refuseTooBig(theme, changes, family);
  return changes;
}

// Only a stylesheet, and a file in `served`, those the family is served from,
// may be written over.
function refuseOverwriting(theme: Theme, changes: Map<string, Buffer>, served: string[]): void {
  const names = [...theme.sizes.keys(), ...theme.leftOut];
  for (const name of changes.keys()) {
    // Some file systems take names which differ in case alone for the same.
    const present = names.find((other) => other.toLowerCase() === name.toLowerCase());
    if (present === undefined || theme.stylesheets.has(name) || served.includes(name)) continue;
    throw new Error(`the Theme already has another ${present}, which ${name} would replace: rename or remove it first`);
  }
}

function refuseTooBig(theme: Theme, changes: Map<string, Buffer>, family: string): void {
  if (changes.size === 0) return;
  const sizes = new Map(theme.sizes);
  for (const [name, { length }] of changes) sizes.set(name, length);
  const size = [...sizes.values()].reduce((sum, size) => sum + size, 0);
  if (size <= secretSize) return;
  const most = `a Secret holds at most 1 MiB, ${secretSize} bytes`;
  throw new Error(`with ${family} the files of the Theme would hold ${size} bytes together, and ${most}`);
}

// The Theme's stylesheet of that name, or an empty one when it has none.
function stylesheetOf(theme: Theme, name: string): Stylesheet {
  return theme.stylesheets.get(name) ?? parseStylesheet(name, Buffer.alloc(0));
}

// The rules of a stylesheet which load `family`, apart from its italics. One
// nested in another rule loads nothing.
function fontRules(stylesheet: Stylesheet, family: string): FontRule[] {
  return stylesheet.rules
    .filter(({ atRules, selectors }) => selectors.length === 0 && atRules.join().toLowerCase() === "@font-face")
    .flatMap((rule) => {
      const declarations = stylesheet.declarations.filter((declaration) => declaration.rule === rule);
      const valueOf = (name: string) => declarations.findLast((declaration) => declaration.name === name)?.value;
      const name = valueOf("font-family")?.replace(/^["']|["']$/g, "");
      if (name?.toLowerCase() !== family.toLowerCase()) return [];
      if ((valueOf("font-style") ?? "normal").toLowerCase() !== "normal") return [];
      const weights = (valueOf("font-weight") ?? "normal").split(" ").map(weightOf);
      if (weights.some(Number.isNaN)) return [];
      const files = declarations.flatMap(({ urls }) => urls.map((url) => themeFile(url.name) ?? ""));
      return [{ files, weights: [Math.min(...weights), Math.max(...weights)], rule }];
    });
}

function weightOf(value: string): number {
  return { normal: 400, bold: 700 }[value.toLowerCase()] ?? Number(value);
}

// The font stylesheet with a rule for each of `fonts`: in place of the one
// which loads a file of the same name, or after all it holds.
function withFontRules(stylesheet: Stylesheet, family: string, fonts: NewFont[]): Buffer {
  const lineEnd = lineEndOf(stylesheet.bytes.toString("latin1"));
  const ruleFor = ({ name, weights }: NewFont) => fontFaceOf(family, weights, name).replaceAll("\n", lineEnd);
  const replaced = fontRules(stylesheet, family).flatMap(({ files, rule }) => {
    const font = fonts.find(({ name }) => files.includes(name));
    return font ? [{ font, rule }] : [];
  });

  let { bytes } = stylesheet;
  for (const font of fonts.filter((font) => !replaced.some((other) => other.font === font))) {
    const endsLine = bytes.length === 0 || bytes.at(-1) === 0x0a;
    const gap = `${endsLine ? "" : lineEnd}${bytes.length === 0 ? "" : lineEnd}`;
    bytes = Buffer.concat([bytes, Buffer.from(gap + ruleFor(font))]);
  }
  // From the last to the first, so that the offsets of those before it hold.
  for (const { font, rule } of replaced.toReversed()) {
    const written = Buffer.from(ruleFor(font).trimEnd());
    bytes = Buffer.concat([bytes.subarray(0, rule.start), written, bytes.subarray(rule.end)]);
  }

  // A rule or a comment without its end takes in what is written after it.
  const found = fontRules(parseStylesheet(fontStylesheet, bytes), family);
  if (!fonts.every(({ name }) => found.some(({ files }) => files.includes(name)))) {
    throw new Error(`the last rule or comment of ${fontStylesheet} has no end, so close it first`);
  }
  return bytes;
}

// Whether a web browser loads the font stylesheet with this one, whatever it
// shows the page on.
function importsFonts({ imports }: Stylesheet): boolean {
  return imports.some(
    ({ url, ignored, conditions }) => !ignored && conditions === "" && themeFile(url) === fontStylesheet,
  );
}

// What an import can't go before: a byte order mark and a @charset, which only
// count at the start of the file. A comment on the file as a whole, which a
// blank line or the end of the file follows, keeps its place there too.
const opening = new RegExp(
  [
    String.raw`^(?:\xef\xbb\xbf)?`,
    String.raw`(?:@charset "[^"]*";(?:[ \t]*\r?\n)?)?`,
    String.raw`(?:\s*/\*[^*]*\*+(?:[^/*][^*]*\*+)*/[ \t]*(?:\r?\n[ \t]*\r?\n|\s*$))*`,
  ].join(""),
);

// The stylesheet with the import on a line of its own, before every rule.
function withFontImport({ bytes }: Stylesheet): Buffer {
  const source = bytes.toString("latin1");
  const lineEnd = lineEndOf(source);
  const [before] = opening.exec(source)!;
  const after = source.slice(before.length);
  const startsLine = /^(?:\xef\xbb\xbf)?$|\n$/.test(before);
  const isApart = /^(?:\s*$|\s*\n|@import\b)/.test(after);
  const line = `${startsLine ? "" : lineEnd}@import url("${fontStylesheet}");${lineEnd}${isApart ? "" : lineEnd}`;
  return Buffer.from(before + line + after, "latin1");
}

function lineEndOf(source: string): string {
  return source.includes("\r\n") ? "\r\n" : "\n";
}
