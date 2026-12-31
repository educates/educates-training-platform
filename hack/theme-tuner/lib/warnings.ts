// What a Theme's author may want to look at but which doesn't break it: the text
// which is hard to read on its background, and that whose contrast isn't judged.

import { rootProperties, unreadDeclarations } from "./cascade.ts";
import { declaredModes, type Mode } from "./color-modes.ts";
import { components, type Page, type Pair } from "./components.ts";
import { contrastOf, readableContrast } from "./contrast.ts";
import type { Declaration } from "./stylesheet.ts";
import { pageDeclarations, themeStylesheets, type Theme } from "./theme.ts";

export type Warning = ContrastWarning | UnreadWarning;

export interface ContrastWarning {
  // Whether the contrast is low, or couldn't be told.
  rule: "low-contrast" | "unknown-contrast";
  // Where the Theme sets one of the two colours, the text's first, or null
  // where both are Educates' own.
  file: string | null;
  line: number | null;
  message: string;
  // The pair's tokens, the mode, and the ratio, or null when it couldn't be
  // told.
  text: string;
  background: string;
  mode: Mode;
  ratio: number | null;
  // The components it is seen in, by their labels.
  components: string[];
}

// A token, or a property one takes its value from, which the Theme sets in a
// rule that isn't read, so that the contrast isn't judged with that value.
export interface UnreadWarning {
  rule: "unread-token";
  file: string;
  line: number;
  message: string;
  token: string;
  // The components with a pair which uses it, by their labels.
  components: string[];
}

const stylesheetOf: Record<Page, (typeof themeStylesheets)[number]> = {
  dashboard: "workshop-dashboard.css",
  instructions: "workshop-instructions.css",
  portal: "training-portal.css",
};

// The warnings for a Theme, in the order of its files and their lines, with
// those for Educates' own colours last. `styles` holds what Educates' own
// stylesheets declare for each page.
export function warningsIn(theme: Theme, styles: Record<Page, Declaration[]>): Warning[] {
  const warnings = new Map<string, Warning>();
  // The same warning is found for several components, and for several pages
  // when a pair's colours are Educates' own or its stylesheet is shared.
  const add = (warning: Warning, label: string) => {
    const key = JSON.stringify(warning);
    if (!warnings.has(key)) warnings.set(key, warning);
    const seenIn = warnings.get(key)!.components;
    if (!seenIn.includes(label)) seenIn.push(label);
  };
  for (const [page, file] of Object.entries(stylesheetOf) as [Page, string][]) {
    const own = pageDeclarations(theme, file);
    const fromTheme = new Set(own);
    const unread = unreadDeclarations(own);
    for (const mode of declaredModes(own)?.modes ?? ["light"]) {
      const properties = rootProperties([...styles[page], ...own], mode);
      for (const { label, pairs } of components.filter(({ selectors }) => page in selectors)) {
        for (const pair of pairs.filter((pair) => (pair.page ?? page) === page)) {
          const used = new Set([pair.text, pair.background[0]]);
          const warning = warningFor(pair, mode, fromTheme, (name) => {
            used.add(name);
            return properties.get(name);
          });
          if (warning) add(warning, label);
          for (const declaration of unread) {
            // Where the root element has its value too, that is the one judged.
            if (!used.has(declaration.name) || properties.get(declaration.name) === declaration) continue;
            add(unreadWarning(declaration), label);
          }
        }
      }
    }
  }
  return [...warnings.values()]
    .map((warning) => ({ ...warning, message: `${warning.message} (${warning.components.join(", ")})` }))
    .sort(byPlace);
}

// The warning for a pair, with no components yet, or undefined when its text
// is readable. `fromTheme` holds the Theme's declarations, and `declarationOf`
// gives the one a property takes its value from.
function warningFor(
  pair: Pair,
  mode: Mode,
  fromTheme: Set<Declaration>,
  declarationOf: (name: string) => Declaration | undefined,
): ContrastWarning | undefined {
  const used: Declaration[] = [];
  const contrast = contrastOf(pair, (name) => {
    const declaration = declarationOf(name);
    if (declaration) used.push(declaration);
    return declaration?.value;
  });
  if ("ratio" in contrast && contrast.ratio >= readableContrast) return undefined;
  const place = used.find((declaration) => fromTheme.has(declaration));
  const [background] = pair.background;
  const names = `${pair.text} on ${background}`;
  const found = { file: place?.file ?? null, line: place?.line ?? null, text: pair.text, background, mode };
  if ("unknown" in contrast) {
    const message = `the contrast of ${names} in ${mode} mode can't be told, since ${contrast.unknown}`;
    return { rule: "unknown-contrast", ...found, ratio: null, message, components: [] };
  }
  // A ratio just below the least isn't rounded up to it.
  const ratio = Math.min(Number(contrast.ratio.toFixed(2)), readableContrast - 0.01);
  const message = `${names} has a contrast of ${ratio.toFixed(2)}:1 in ${mode} mode, below ${readableContrast}:1`;
  return { rule: "low-contrast", ...found, ratio, message, components: [] };
}

function unreadWarning({ name, file, line, rule }: Declaration): UnreadWarning {
  const place = [...rule.atRules, rule.selectors.join(", ")].join(" ").trim();
  const message = `${name} is set under ${place}, which isn't read here, so the contrast with this value wasn't judged`;
  return { rule: "unread-token", file, line, message, token: name, components: [] };
}

function byPlace(a: Warning, b: Warning): number {
  if (a.file === b.file) return (a.line ?? 0) - (b.line ?? 0);
  if (a.file === null || b.file === null) return a.file === null ? 1 : -1;
  return a.file < b.file ? -1 : 1;
}
