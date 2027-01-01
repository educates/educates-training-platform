// What there is to say about where a value of Educates' own defaults comes from,
// and where a change of it goes.

import type { Mode } from "../../lib/color-modes.ts";
import type { PageKind } from "../../lib/components.ts";
import type { Catalogue, CatalogueToken } from "../catalogue.ts";
import type { State } from "./state.ts";

export const pageNames: Record<PageKind, string> = {
  dashboard: "dashboard",
  instructions: "instructions",
  portal: "training portal",
};

const list = new Intl.ListFormat("en-GB");

export function defaultsSource({ catalogue, changes }: State, token: CatalogueToken, mode: Mode): string {
  const { light, dark } = token.places!;
  if (light.length + dark.length === 0) return "No stylesheet of Educates sets it, so there is no value to change here.";
  const places = mode === "light" ? light : dark;
  const isChanged = changes.tokens[token.name]?.[mode] !== undefined;
  if (places.length === 0) {
    if (isChanged) return `Changed. Educates has no ${mode} value, and a save adds one.`;
    if (mode === "light") return "Educates has no light value.";
    return "The light value, which dark mode keeps since Educates has no dark one.";
  }
  // The files which differ from the first one are in a note of their own.
  const [{ value }] = places;
  const same = places.filter((place) => place.value === value);
  const inFiles = list.format(same.map(({ file, line }) => `${nameOf(file)}:${line} ${ownerOf(catalogue, file)}`));
  if (!isChanged) return `In ${inFiles}.`;
  const { triplet } = token;
  const saved = triplet ? ` A save changes Bootstrap's ${triplet}, which the token takes its value from.` : "";
  return `Changed. Educates has ${value}, in ${inFiles}.${saved}`;
}

// How the stylesheets differ on a value, or "" when they don't.
export function defaultsDisagreement(catalogue: Catalogue, { disagreement }: CatalogueToken, mode: Mode): string {
  const given = (disagreement[mode] ?? []).map(
    ({ stylesheet, value }) => `${value} in ${nameOf(stylesheet)} ${ownerOf(catalogue, stylesheet)}`,
  );
  if (given.length === 0) return "";
  return `Educates' stylesheets differ: ${list.format(given)}. A change gives them all one value.`;
}

const nameOf = (path: string) => path.split("/").at(-1);

// What a stylesheet is of, since two of them have the same name.
function ownerOf({ pages }: Catalogue, stylesheet: string): string {
  const page = (Object.keys(pages) as PageKind[]).find((page) => pages[page].stylesheet === stylesheet);
  return `of the ${page ? pageNames[page] : "default Theme"}`;
}
