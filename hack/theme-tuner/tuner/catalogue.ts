// The theme tokens as the tuner shows them: what each one is, and what every
// page gets for it, from the Theme or from Educates. It is read from the files
// as they are at the time.

import { rootProperties, unreadDeclarations } from "../lib/cascade.ts";
import { declaredModes, type Mode } from "../lib/color-modes.ts";
import type { Page } from "../lib/components.ts";
import { readPageStyles } from "../lib/page-styles.ts";
import type { Declaration } from "../lib/stylesheet.ts";
import { pageDeclarations, readTheme, stylesheetOf } from "../lib/theme.ts";
import { readTokens, type Token } from "../lib/tokens.ts";
import type { Sources } from "./previews.ts";

export interface Catalogue {
  // The Theme's directory, which tells one Theme from another.
  theme: string;
  tokens: CatalogueToken[];
  pages: Record<Page, PageCatalogue>;
}

export interface CatalogueToken {
  name: string;
  // A role token is read by every page, a component token by the parts of a
  // workshop session, and a terminal token by the dashboard's terminals.
  kind: "role" | "component" | "terminal";
  // The pages whose stylesheets a Theme sets it in, first the one which reads
  // it, for a token that isn't read by all of them.
  pages: Page[];
  holds: "color" | "other";
  // Bootstrap's triplet which Educates' own value of the token follows, such
  // as --bs-primary-rgb.
  triplet?: string;
  // What each stylesheet of the Theme gives, in a mode in which they differ. A
  // value is null in one which leaves the token unset.
  disagreement: Partial<Record<Mode, ({ stylesheet: string } & (Place | { value: null }))[]>>;
  // Where the Theme sets it for part of a page, or for some times alone.
  elsewhere: (Place & { where: string })[];
}

export interface PageCatalogue {
  // The Theme's stylesheet which the page loads.
  stylesheet: string;
  // The modes the page offers, and where the Theme declares them.
  modes: Mode[];
  modesPlace: Place | null;
  // The value of each custom property of the root element, by its name.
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
}

const pages = Object.keys(stylesheetOf) as Page[];

export async function readCatalogue({ checkout, theme: directory }: Sources): Promise<Catalogue> {
  const theme = await readTheme(directory);
  const styles = await readPageStyles(checkout);
  const declarations = byPage((page) => pageDeclarations(theme, stylesheetOf[page]));
  const catalogues = byPage((page) => pageCatalogue(page, styles[page], declarations[page]));
  const tokens = [...(await readTokens(checkout)).values()].map((token): CatalogueToken => {
    const kind = token.terminal ? "terminal" : isRole(token, catalogues) ? "role" : "component";
    const ofKind = { role: pages, component: ["instructions", "dashboard"] as Page[], terminal: ["dashboard"] as Page[] };
    const triplet = /^rgb\(var\((--bs-[\w-]+-rgb)\)\)$/.exec(token.declarations.light[0]?.value ?? "")?.[1];
    return {
      name: token.name,
      kind,
      pages: ofKind[kind],
      holds: token.color ? "color" : "other",
      ...(triplet && { triplet }),
      disagreement: disagreementOn(token.name, ofKind[kind].map((page) => catalogues[page])),
      elsewhere: elsewhere(token.name, Object.values(declarations).flat()),
    };
  });
  return { theme: directory, tokens, pages: catalogues };
}

function byPage<T>(of: (page: Page) => T): Record<Page, T> {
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
  });
  const declared = declaredModes(theme);
  return {
    stylesheet: stylesheetOf[page],
    modes: declared?.modes ?? ["light"],
    modesPlace: declared ? placeOf(declared.declaration) : null,
    values: {
      light: mapped(light, valueOf),
      dark: mapped(dark, (declaration, name) => ({
        ...valueOf(declaration),
        ...(fromTheme.has(declaration) && light.get(name) === declaration && { fromLight: true as const }),
      })),
    },
    own: { light: mapped(rootProperties(styles, "light"), placeOf), dark: mapped(rootProperties(styles, "dark"), placeOf) },
  };
}

function mapped<T>(
  properties: Map<string, Declaration>,
  of: (declaration: Declaration, name: string) => T,
): Record<string, T> {
  return Object.fromEntries([...properties].map(([name, declaration]) => [name, of(declaration, name)]));
}

function placeOf({ value, file, line }: Declaration): Place {
  return { value, file, line };
}

// What the pages which read a token, or whose stylesheet sets it, get for it
// from the Theme, in each mode in which that isn't the same.
function disagreementOn(name: string, pages: PageCatalogue[]): CatalogueToken["disagreement"] {
  const disagreement: CatalogueToken["disagreement"] = {};
  for (const mode of ["light", "dark"] as const) {
    const given = pages.flatMap(({ stylesheet, values, own }) => {
      const { by, ...place } = values[mode][name] ?? {};
      if (by === "theme") return [{ stylesheet, value: place.value!, file: place.file!, line: place.line! }];
      return name in own[mode] ? [{ stylesheet, value: null }] : [];
    });
    if (new Set(given.map(({ value }) => value)).size > 1) disagreement[mode] = given;
  }
  return disagreement;
}

function elsewhere(name: string, declarations: Declaration[]): CatalogueToken["elsewhere"] {
  const found = unreadDeclarations(declarations.filter((declaration) => declaration.name === name)).map(
    (declaration) => ({
      ...placeOf(declaration),
      where: [...declaration.rule.atRules, declaration.rule.selectors.join(", ")].filter(Boolean).join(" "),
    }),
  );
  // A stylesheet which several pages import has each of them once for a page.
  return [...new Map(found.map((place) => [`${place.file}:${place.line}`, place])).values()];
}
