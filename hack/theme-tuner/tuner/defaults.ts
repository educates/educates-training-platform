// Educates' own defaults as the tuner opens them: what the stylesheets of the
// three kinds of page and those of the default Theme give the pages, read from
// the checkout as it is at the time.

import { join } from "node:path";
import { rootProperties } from "../lib/cascade.ts";
import { bootstrap, defaultTheme, stylesheets } from "../lib/checkout.ts";
import type { Mode } from "../lib/color-modes.ts";
import type { Page } from "../lib/components.ts";
import { readStylesheet, type Declaration, type Stylesheet } from "../lib/stylesheet.ts";
import { stylesheetOf } from "../lib/theme.ts";
import { readTokens, type Token, type Tokens } from "../lib/tokens.ts";
import {
  byPage,
  comparable,
  elsewhere,
  mapped,
  placeOf,
  tripletOf,
  type Catalogue,
  type CatalogueToken,
  type GivenValue,
  type PageCatalogue,
  type PageValue,
  type Place,
} from "./catalogue.ts";
import { isColor, isOf, mixesIn, mixName, type Mix, type ScopedProperty } from "./mixes.ts";

const pages = Object.keys(stylesheets) as Page[];

// The stylesheets which are Educates' own, by their paths in the checkout: that
// of each page, and that of the default Theme for it, which applies after it.
export const defaultsStylesheets = byPage((page) => [stylesheets[page], `${defaultTheme}/${stylesheetOf[page]}`]);

export interface Defaults {
  checkout: string;
  // Those stylesheets and Bootstrap's, which every page loads before them.
  sheets: Map<string, Stylesheet>;
  tokens: Tokens;
}

export async function readDefaults(checkout: string): Promise<Defaults> {
  const paths = [bootstrap, ...Object.values(defaultsStylesheets).flat()];
  const read = await Promise.all(paths.map((path) => readStylesheet(join(checkout, path), path)));
  return { checkout, sheets: new Map(read.map((sheet) => [sheet.file, sheet])), tokens: await readTokens(checkout) };
}

export function defaultsCatalogue({ checkout, sheets, tokens }: Defaults): Catalogue {
  const own = byPage((page) => defaultsStylesheets[page].flatMap((path) => sheets.get(path)!.declarations));
  const mixes = mixesIn(Object.values(own).flat());
  const catalogues = byPage((page) => pageCatalogue(page, sheets.get(bootstrap)!.declarations, own[page], mixes));
  return {
    opened: "defaults",
    theme: `Educates' own defaults in ${checkout}`,
    tokens: [
      ...[...tokens.values()].map((token) => tokenOf(token, own, catalogues)),
      ...mixes.map((mix) => mixTokenOf(mix, own, catalogues)),
    ],
    pages: catalogues,
  };
}

function pageCatalogue(page: Page, shared: Declaration[], own: Declaration[], mixes: Mix[]): PageCatalogue {
  const [light, dark] = (["light", "dark"] as const).map((mode) => {
    const properties = rootProperties([...shared, ...own], mode);
    for (const mix of mixes.filter(({ selector }) => selector !== undefined)) {
      const taken = (mode: Mode) => own.findLast((declaration) => isOf(mix, mode, declaration));
      const declaration = taken(mode) ?? taken("light");
      if (declaration) properties.set(mixName(mix), declaration);
    }
    return properties;
  });
  const valueOf = (declaration: Declaration): PageValue => ({ ...placeOf(declaration), by: "educates" });
  const values = {
    light: mapped(light, valueOf),
    dark: mapped(dark, (declaration, name) => ({
      ...valueOf(declaration),
      ...(light.get(name) === declaration && { fromLight: true as const }),
    })),
  };
  // Both modes have values to tune, whichever the default Theme offers.
  return { stylesheet: stylesheets[page], modes: ["light", "dark"], modesPlace: null, values, own: values };
}

type ByPage<T> = Record<Page, T>;

function tokenOf(token: Token, own: ByPage<Declaration[]>, catalogues: ByPage<PageCatalogue>): CatalogueToken {
  const { name, terminal, color } = token;
  const { declaring, places } = placesOf(own, { property: name });
  const triplet = tripletOf(token);
  return {
    name,
    kind: terminal ? "terminal" : declaring.length === pages.length ? "role" : "component",
    // The terminals read a token which nothing declares too.
    pages: declaring.length > 0 ? declaring : ["dashboard"],
    holds: color ? "color" : "other",
    ...(triplet && { triplet }),
    disagreement: disagreementOn(places, triplet, declaring.map((page) => catalogues[page])),
    elsewhere: elsewhere(name, Object.values(own).flat()),
    places,
  };
}

function mixTokenOf(mix: Mix, own: ByPage<Declaration[]>, catalogues: ByPage<PageCatalogue>): CatalogueToken {
  const { declaring, places } = placesOf(own, mix);
  const isColorOn = (page: Page) => isColor(catalogues[page].values.light[mixName(mix)]?.value ?? "");
  return {
    name: mixName(mix),
    kind: "mix",
    pages: declaring,
    holds: declaring.every(isColorOn) ? "color" : "other",
    disagreement: disagreementOn(places, undefined, []),
    elsewhere: [],
    places,
    mix,
  };
}

// Where the stylesheets give a property its value in each mode, and the pages
// whose stylesheets do.
function placesOf(own: ByPage<Declaration[]>, scoped: ScopedProperty) {
  const giving = (mode: Mode) => (declaration: Declaration) => isOf(scoped, mode, declaration);
  const all = Object.values(own).flat();
  const declaring = pages.filter((page) => own[page].some(giving("light")) || own[page].some(giving("dark")));
  const [light, dark] = [giving("light"), giving("dark")].map((gives) => all.filter(gives).map(placeOf));
  return { declaring, places: { light, dark } };
}

// What each stylesheet gives for a token, in a mode in which that isn't the
// same: its own value, or that of the triplet its value is taken from.
function disagreementOn(
  places: Record<Mode, Place[]>,
  triplet: string | undefined,
  pages: PageCatalogue[],
): CatalogueToken["disagreement"] {
  const disagreement: CatalogueToken["disagreement"] = {};
  for (const mode of ["light", "dark"] as const) {
    const given = places[mode].map(({ file, ...place }): GivenValue => ({ stylesheet: file, file, ...place }));
    const triplets = pages.flatMap(({ stylesheet, values }): GivenValue[] => {
      const place = triplet && values[mode][triplet];
      return place ? [{ stylesheet, value: `rgb(${place.value})`, file: place.file, line: place.line }] : [];
    });
    const differing = [given, triplets].find((values) => new Set(values.map(({ value }) => comparable(value))).size > 1);
    if (differing) disagreement[mode] = differing;
  }
  return disagreement;
}
