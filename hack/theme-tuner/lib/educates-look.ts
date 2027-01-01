// What a draft takes from Educates' own look, read from a checkout.

import { join } from "node:path";
import { hexOf } from "../brand/color.ts";
import type { Rgb } from "../brand/contrast.ts";
import type { Educates, EducatesMode, TokenValues } from "../brand/derive.ts";
import { rootProperties } from "./cascade.ts";
import { defaultThemeStylesheets } from "./checkout.ts";
import { modes, type Mode } from "./color-modes.ts";
import { backgroundOf, type Properties } from "./contrast.ts";
import { readPageStyles } from "./page-styles.ts";
import { readStylesheet, type Declaration } from "./stylesheet.ts";

export interface EducatesLook {
  colors: Educates;
  // The fonts of the text, as a font-family list.
  fonts: string;
  // The values which the default Theme gives the terminal tokens.
  terminals: Record<Mode, TokenValues>;
}

export async function readEducatesLook(checkout: string): Promise<EducatesLook> {
  // The instructions' page has every token but the terminals', and the other
  // pages give the ones they share with it the same values.
  const { instructions } = await readPageStyles(checkout);
  const [light, dark] = modes.map((mode) => propertiesIn(instructions, mode));
  const ink = colorOf("--educates-color-ink", light);
  return {
    colors: {
      ink: hexOf(ink.map((channel) => channel / 255)),
      light: colorsIn(light),
      dark: colorsIn(dark),
    },
    fonts: valueOf("--educates-font-sans", light),
    terminals: await readTerminals(checkout),
  };
}

// The background of the instructions' page, over that of every page.
const pageBackgrounds = ["--educates-page-background", "--educates-color-background"];
const noteBackground = "--educates-admonition-note-background";
const noteInk = "--educates-admonition-note-ink";
// Links stand on the pages and in the admonitions.
const linkBackgrounds = [
  ...pageBackgrounds,
  noteBackground,
  "--educates-admonition-warning-background",
  "--educates-admonition-danger-background",
];
const header = "--educates-color-header";

function colorsIn(properties: Properties): EducatesMode {
  const withAccent =
    (accent: string): Properties =>
    (name) =>
      name === "--educates-color-accent" ? accent : properties(name);
  return {
    pages: pageBackgrounds.map((token) => colorOf(token, properties)),
    linkBackgrounds: (accent) => linkBackgrounds.map((token) => colorOf(token, withAccent(accent))),
    header: valueOf(header, properties),
    headerColor: (accent) => colorOf(header, withAccent(accent)),
    noteInk: valueOf(noteInk, properties),
    noteInkColor: (accent) => backgroundOf([noteInk, noteBackground, ...pageBackgrounds], withAccent(accent)).channels,
    noteBackground: (accent) => colorOf(noteBackground, withAccent(accent)),
  };
}

// The colour a token shows on the instructions' page.
function colorOf(token: string, properties: Properties): Rgb {
  return backgroundOf([token, ...pageBackgrounds], properties).channels;
}

function valueOf(token: string, properties: Properties): string {
  const value = properties(token);
  if (value === undefined) throw new Error(`Educates' stylesheets give ${token} no value`);
  return value;
}

function propertiesIn(declarations: Declaration[], mode: Mode): Properties {
  const properties = rootProperties(declarations, mode);
  return (name) => properties.get(name)?.value;
}

async function readTerminals(checkout: string): Promise<Record<Mode, TokenValues>> {
  const { dashboard } = defaultThemeStylesheets;
  const { declarations } = await readStylesheet(join(checkout, dashboard), dashboard);
  const valuesIn = (mode: Mode) =>
    Object.fromEntries(
      [...rootProperties(declarations, mode)]
        .filter(([name]) => name.startsWith("--educates-terminal-"))
        .map(([name, { value }]) => [name, value]),
    );
  return { light: valuesIn("light"), dark: valuesIn("dark") };
}
