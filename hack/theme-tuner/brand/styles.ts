// The styles a page wears on a screen in the light scheme, and the candidates
// for its brand that they and its markup give.

import { splitSelectorList, subjectOf, type Compound, type Declaration, type StyleRule } from "./css.ts";
import { attribute, descendants, type MarkupElement } from "./html.ts";
import { compoundOf, describe } from "./page.ts";
import {
  appliesToLightScreen,
  CustomProperties,
  selectsDarkMode,
  styleAttributeDeclarations,
  type Sheet,
} from "./stylesheets.ts";

export interface Styles {
  // The address of the page.
  pageUrl: string;
  // Its rules that apply to a screen in the light scheme, each with its sheet.
  rules: { sheet: Sheet; rule: StyleRule }[];
  // Its style attributes, each with its element.
  inline: { node: MarkupElement; declarations: Declaration[] }[];
  // The custom properties both give.
  properties: CustomProperties;
}

// The styles of the page at `pageUrl`, from `sheets` and the style attributes
// of `document`.
export function stylesOf(document: MarkupElement, pageUrl: string, sheets: Sheet[]): Styles {
  const rules = sheets.flatMap((sheet) =>
    sheet.rules.flatMap((rule) => (rule.kind === "style" && appliesToLightScreen(rule.media) ? [{ sheet, rule }] : [])),
  );
  const inline = [...descendants(document)]
    .filter((node) => attribute(node, "style") !== undefined)
    .map((node) => ({ node, declarations: styleAttributeDeclarations(attribute(node, "style")!) }));
  const properties = new CustomProperties(
    rules.map(({ rule }) => rule),
    inline.flatMap(({ declarations }) => declarations.map(({ value }) => value)),
  );
  return { pageUrl, rules, inline, properties };
}

// Calls `visit` for each selector of the rules, leaving out those of a dark
// mode, and for each style attribute, with the compound selector its
// declarations apply to, and the address and the place where the page gives
// them.
export function eachStyledSubject(
  { pageUrl, rules, inline }: Styles,
  visit: (subject: Compound, declarations: Declaration[], url: string, where: string) => void,
): void {
  for (const { sheet, rule } of rules) {
    for (const selector of splitSelectorList(rule.selector)) {
      if (!selectsDarkMode(selector)) visit(subjectOf(selector), rule.declarations, sheet.url, selector);
    }
  }
  for (const { node, declarations } of inline) {
    visit(compoundOf(node), declarations, pageUrl, `style attribute of ${describe(node)}`);
  }
}

// Where the page gives a candidate: the address of the page, its manifest or
// a stylesheet, where in it, such as a selector, and, from a style, the
// property and the custom property the value comes through.
export interface CandidateLocation {
  url: string;
  where: string;
  property?: string;
  via?: string;
}

// How often the page gives a candidate, and the first places it does.
export interface Occurrences {
  count: number;
  found: CandidateLocation[];
}

// How many places are listed for a candidate, which still counts them all.
const foundLimit = 5;

// The candidates of one kind, each with where the page gives it.
export class Candidates<T extends object> {
  private readonly byKey = new Map<string, T & Occurrences>();

  // Counts `candidate`, known by `key`, once more, or `count` times more.
  add(key: string, candidate: T, location: CandidateLocation, count = 1): void {
    const known = this.byKey.get(key) ?? { ...candidate, count: 0, found: [] };
    this.byKey.set(key, known);
    known.count += count;
    if (known.found.length < foundLimit) known.found.push(location);
  }

  // The candidates in the order `rank` gives them, lowest first, and those of
  // one rank by how often the page gives them, most often first.
  ranked(rank: (candidate: T) => number): (T & Occurrences)[] {
    return [...this.byKey.values()].sort((a, b) => rank(a) - rank(b) || b.count - a.count);
  }
}
