// The fonts a page's styles give its text and its headings, and how the page
// loads each.

import { splitSelectorList, subjectOf, type Compound } from "./css.ts";
import { resolve, selectsRoot } from "./page.ts";
import type { FetchReport } from "./reach.ts";
import { Candidates, type Occurrences, type Styles } from "./styles.ts";
import { customPropertiesUsedIn, type Sheet } from "./stylesheets.ts";

// What a font is used for, in the order they are listed.
const fontUses = ["text", "headings"] as const;

export interface Font extends Occurrences {
  use: (typeof fontUses)[number];
  // The first family of the stack that isn't a name of the browser's or the
  // system's own, such as sans-serif.
  family: string;
  // The whole font-family list it comes from.
  stack: string[];
  // Empty when the page loads the family from nowhere it can be seen, as with
  // one installed on the reader's computer.
  sources: FontSource[];
}

export interface FontSource {
  // "font-face" for a file an @font-face rule loads, "stylesheet" for a
  // stylesheet whose address names the family, as a font service's does.
  kind: "font-face" | "stylesheet";
  url: string;
  // The stylesheet the @font-face rule is in, and the weight and style it
  // gives the file.
  declaredIn?: string;
  weight?: string;
  style?: string;
}

// The names in a font-family list that name no family of their own but the
// browser's or the system's.
export const genericFamilies = new Set([
  "serif",
  "sans-serif",
  "monospace",
  "cursive",
  "fantasy",
  "system-ui",
  "ui-serif",
  "ui-sans-serif",
  "ui-monospace",
  "ui-rounded",
  "math",
  "emoji",
  "fangsong",
  "-apple-system",
  "blinkmacsystemfont",
  "inherit",
  "initial",
  "unset",
  "revert",
  "revert-layer",
]);

// The families of a font-family value, unquoted.
function familiesIn(value: string): string[] {
  return splitSelectorList(value)
    .map((family) => family.replace(/^(["'])(.*)\1$/, "$2").trim())
    .filter(Boolean);
}

// The font-family part of a font shorthand: what follows its size and line
// height.
function shorthandFamilies(value: string): string | undefined {
  const sizes = String.raw`[\d.]+(?:px|r?em|%|pt|vw|vh|ch|ex|lh)|xx-small|x-small|small|medium|large|x-large|xx-large|larger|smaller`;
  return new RegExp(String.raw`(?:^|\s)(?:${sizes})(?:\s*\/\s*\S+)?\s+(.+)$`, "i").exec(value)?.[1];
}

// What a rule's subject sets the font of: the text, from the root or the
// body, or the headings.
function fontUseOf(subject: Compound): Font["use"] | undefined {
  if (subject.pseudoElement) return undefined;
  if (selectsRoot(subject)) return "text";
  if (/^h[1-6]$/.test(subject.type) || subject.classes.some((name) => /^h[1-6]$|heading|headline/i.test(name))) {
    return "headings";
  }
  return undefined;
}

export function fontsOf(sheets: Sheet[], reports: FetchReport[], { rules, properties }: Styles): Font[] {
  const sources = fontSources(sheets, reports);
  const fonts = new Candidates<Omit<Font, keyof Occurrences>>();
  for (const { sheet, rule } of rules) {
    for (const selector of splitSelectorList(rule.selector)) {
      const use = fontUseOf(subjectOf(selector));
      if (!use) continue;
      for (const { property, value } of rule.declarations) {
        if (property !== "font-family" && property !== "font") continue;
        const resolved = properties.resolve(value);
        const stack = familiesIn((property === "font" ? shorthandFamilies(resolved) : resolved) ?? "");
        const family = stack.find((name) => !genericFamilies.has(name.toLowerCase()));
        if (!family) continue;
        const name = family.toLowerCase();
        const via = customPropertiesUsedIn(value)[0];
        fonts.add(
          `${use} ${name}`,
          { use, family, stack, sources: sources.get(name) ?? [] },
          { url: sheet.url, where: selector, property, ...(via && { via }) },
        );
      }
    }
  }
  return fonts.ranked(({ use }) => fontUses.indexOf(use));
}

// How the page loads each font family, by its name in lowercase: the
// stylesheets whose addresses name families in a family parameter, as Google
// Fonts' and Bunny Fonts' do, and the files of its @font-face rules.
function fontSources(sheets: Sheet[], reports: FetchReport[]): Map<string, FontSource[]> {
  const sources = new Map<string, FontSource[]>();
  const add = (family: string, source: FontSource) => {
    const name = family.toLowerCase();
    sources.set(name, [...(sources.get(name) ?? []), source]);
  };
  for (const { url } of reports) {
    for (const parameter of new URL(url).searchParams.getAll("family")) {
      for (const family of parameter.split("|")) {
        const name = family.split(":")[0].trim();
        if (name) add(name, { kind: "stylesheet", url });
      }
    }
  }
  for (const sheet of sheets) {
    for (const rule of sheet.rules) {
      if (rule.kind !== "font-face") continue;
      const value = (property: string) =>
        rule.declarations.find((declaration) => declaration.property === property)?.value;
      const family = familiesIn(value("font-family") ?? "")[0];
      if (!family) continue;
      const [weight, style] = [value("font-weight"), value("font-style")];
      for (const match of (value("src") ?? "").matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s]*))\s*\)/g)) {
        const url = resolve(match[1] ?? match[2] ?? match[3], sheet.url);
        if (!url) continue;
        add(family, {
          kind: "font-face",
          url,
          declaredIn: sheet.url,
          ...(weight && { weight }),
          ...(style && { style }),
        });
      }
    }
  }
  return sources;
}
