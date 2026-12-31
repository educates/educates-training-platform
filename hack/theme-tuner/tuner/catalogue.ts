// The theme tokens as the tuner shows them: what each one is, and what every
// page gets for it, from the Theme or from Educates. It is read from the files
// as they are at the time.

import { rootProperties, unreadDeclarations } from "../lib/cascade.ts";
import { declaredModes, modeOf, type Mode } from "../lib/color-modes.ts";
import { readColor } from "../lib/colors.ts";
import type { Page } from "../lib/components.ts";
import { readPageStyles } from "../lib/page-styles.ts";
import type { Declaration } from "../lib/stylesheet.ts";
import { pageDeclarations, readTheme, stylesheetOf, type Theme } from "../lib/theme.ts";
import { readTokens, type Token, type Tokens } from "../lib/tokens.ts";
import type { Mix } from "./mixes.ts";
import type { Sources } from "./previews.ts";
import { whereOf } from "./saving/notes.ts";

export interface Catalogue {
  // What is edited: a Theme, or Educates' own defaults.
  opened: "theme" | "defaults";
  // The Theme's directory, which tells one Theme from another, or for Educates'
  // own defaults a name which no directory has.
  theme: string;
  tokens: CatalogueToken[];
  pages: Record<Page, PageCatalogue>;
}

export interface CatalogueToken {
  name: string;
  // A role token is read by every page, a component token by the parts of a
  // workshop session, and a terminal token by the dashboard's terminals. A mix
  // is no token, but a colour mixed from them for a property of its own.
  kind: "role" | "component" | "terminal" | "mix";
  // The pages whose stylesheets a Theme sets it in, first the one which reads
  // it, for a token that isn't read by all of them.
  pages: Page[];
  holds: "color" | "other";
  // Bootstrap's triplet which Educates' own value of the token follows, such
  // as --bs-primary-rgb.
  triplet?: string;
  // What each stylesheet of the Theme gives, in a mode in which they differ. A
  // value is null in one which leaves the token unset, and a stylesheet whose
  // page doesn't offer the mode isn't there.
  disagreement: Partial<Record<Mode, GivenValue[]>>;
  // Where the Theme sets it for part of a page, or for some times alone.
  elsewhere: (Place & { where: string })[];
  // Every place where Educates' stylesheets give its value for the page in each
  // mode, when their defaults are what is edited.
  places?: Record<Mode, Place[]>;
  // What a mix is of.
  mix?: Mix;
}

// What a stylesheet of the Theme gives for a token, or null for nothing.
export type GivenValue = { stylesheet: string } & (Place | { value: null });

export interface PageCatalogue {
  // The Theme's stylesheet which the page loads.
  stylesheet: string;
  // The modes the page offers, and where the Theme declares them.
  modes: Mode[];
  modesPlace: Place | null;
  // The value of each custom property of the root element, by its name, and of
  // each mix.
  values: Record<Mode, Record<string, PageValue>>;
  // The values it has without the Theme.
  own: Record<Mode, Record<string, Place>>;
}

export interface Place {
  value: string;
  // A file of the Theme, by its name, or one of the checkout, by its path.
  file: string;
  line: number;
}

export interface PageValue extends Place {
  by: "theme" | "educates";
  // Whether a value of the dark mode is the Theme's light one, which holds
  // there too.
  fromLight?: true;
  // The value of the Theme's rules for dark mode, where the light one wins over
  // it.
  hidden?: string;
  // Whether a value of the Theme's is from a rule which the tuner leaves alone,
  // such as one for `html:root`.
  leftAlone?: true;
}

const pages = Object.keys(stylesheetOf) as Page[];

export async function readCatalogue({ checkout, theme: directory }: Sources): Promise<Catalogue> {
  return catalogueOf(directory, await readTheme(directory), await readPageStyles(checkout), await readTokens(checkout));
}

// The same, from the files as they were read: the Theme's, the styles Educates
// gives each page, and its theme tokens.
export function catalogueOf(
  directory: string,
  theme: Theme,
  styles: Record<Page, Declaration[]>,
  educatesTokens: Tokens,
): Catalogue {
  const declarations = byPage((page) => pageDeclarations(theme, stylesheetOf[page]));
  const catalogues = byPage((page) => pageCatalogue(page, styles[page], declarations[page]));
  const tokens = [...educatesTokens.values()].map((token): CatalogueToken => {
    const kind = token.terminal ? "terminal" : isRole(token, catalogues) ? "role" : "component";
    const ofKind = { role: pages, component: ["instructions", "dashboard"] as Page[], terminal: ["dashboard"] as Page[] };
    const triplet = tripletOf(token);
    return {
      name: token.name,
      kind,
      pages: ofKind[kind],
      holds: token.color ? "color" : "other",
      ...(triplet && { triplet }),
      disagreement: disagreementOn(token.name, triplet, ofKind[kind].map((page) => catalogues[page])),
      elsewhere: elsewhere(token.name, Object.values(declarations).flat()),
    };
  });
  return { opened: "theme", theme: directory, tokens, pages: catalogues };
}

// Bootstrap's triplet which Educates' own value of a token is taken from.
export function tripletOf({ declarations }: Token): string | undefined {
  return /^rgb\(var\((--bs-[\w-]+-rgb)\)\)$/.exec(declarations.light[0]?.value ?? "")?.[1];
}

export function byPage<T>(of: (page: Page) => T): Record<Page, T> {
  return Object.fromEntries(pages.map((page) => [page, of(page)])) as Record<Page, T>;
}

// Whether every page has the token of its own.
function isRole({ name }: Token, catalogues: Record<Page, PageCatalogue>): boolean {
  return pages.every((page) => name in catalogues[page].own.light);
}

function pageCatalogue(page: Page, styles: Declaration[], theme: Declaration[]): PageCatalogue {
  const fromTheme = new Set(theme);
  const light = rootProperties([...styles, ...theme], "light");
  const dark = rootProperties([...styles, ...theme], "dark");
  const valueOf = (declaration: Declaration): PageValue => ({
    ...placeOf(declaration),
    by: fromTheme.has(declaration) ? "theme" : "educates",
    ...(fromTheme.has(declaration) && modeOf(declaration.rule) === undefined && { leftAlone: true as const }),
  });
  const ofDarkRules = rootProperties(theme.filter(({ rule }) => modeOf(rule) === "dark"), "dark");
  // A dark value which is the same as the light one is the Theme's own too.
  const darkValueOf = (declaration: Declaration, name: string): PageValue => {
    const ofDarkRule = ofDarkRules.get(name);
    const isLight = fromTheme.has(declaration) && light.get(name) === declaration;
    if (!isLight) return valueOf(declaration);
    const value = valueOf(declaration);
    if (ofDarkRule?.value === value.value && !value.leftAlone) return valueOf(ofDarkRule);
    return { ...value, fromLight: true, ...(ofDarkRule && { hidden: ofDarkRule.value }) };
  };
  const declared = declaredModes(theme);
  return {
    stylesheet: stylesheetOf[page],
    modes: declared?.modes ?? ["light"],
    modesPlace: declared ? placeOf(declared.declaration) : null,
    values: {
      light: mapped(light, valueOf),
      dark: mapped(dark, darkValueOf),
    },
    own: { light: mapped(rootProperties(styles, "light"), placeOf), dark: mapped(rootProperties(styles, "dark"), placeOf) },
  };
}

export function mapped<T>(
  properties: Map<string, Declaration>,
  of: (declaration: Declaration, name: string) => T,
): Record<string, T> {
  return Object.fromEntries([...properties].map(([name, declaration]) => [name, of(declaration, name)]));
}

export function placeOf({ value, file, line }: Declaration): Place {
  return { value, file, line };
}

// What the pages which read a token, or whose stylesheet sets it, get for it
// from the Theme, in each mode in which that isn't the same.
function disagreementOn(name: string, triplet: string | undefined, pages: PageCatalogue[]): CatalogueToken["disagreement"] {
  const disagreement: CatalogueToken["disagreement"] = {};
  for (const mode of ["light", "dark"] as const) {
    const offering = pages.filter(({ modes }) => modes.includes(mode));
    const given = offering.flatMap(({ stylesheet, values, own }): GivenValue[] => {
      const ofTheme = (name = "") => (values[mode][name]?.by === "theme" ? values[mode][name] : undefined);
      const direct = ofTheme(name);
      const place = direct ?? ofTheme(triplet);
      if (!place) return name in own[mode] ? [{ stylesheet, value: null }] : [];
      const { file, line } = place;
      return [{ stylesheet, value: direct ? place.value : `rgb(${place.value})`, file, line }];
    });
    if (new Set(given.map(({ value }) => comparable(value))).size > 1) disagreement[mode] = given;
  }
  return disagreement;
}

// A value, or the colour it gives, which can be written in several ways.
export function comparable(value: string | null): string | null {
  const color = value === null ? undefined : readColor(value);
  return color ? [...color.channels.map(Math.round), color.alpha].join(" ") : value;
}

export function elsewhere(name: string, declarations: Declaration[]): CatalogueToken["elsewhere"] {
  // A rule which is for the page as well as a part of it holds the page's value.
  const found = unreadDeclarations(declarations)
    .filter((declaration) => declaration.name === name && modeOf(declaration.rule) === undefined)
    .map((declaration) => ({ ...placeOf(declaration), where: whereOf(declaration.rule) }));
  // A stylesheet which several pages import has each of them once for a page.
  return [...new Map(found.map((place) => [`${place.file}:${place.line}`, place])).values()];
}
