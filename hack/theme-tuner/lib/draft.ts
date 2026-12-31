// A new Theme, from the values chosen for a brand.

import { hexOf } from "../brand/color.ts";
import type { Rgb } from "../brand/contrast.ts";
import { deriveTokens, type BrandColors, type Educates, type EducatesMode, type TokenValues } from "../brand/derive.ts";
import { rootProperties } from "./cascade.ts";
import { colorModesProperty } from "./color-modes.ts";
import { backgroundOf } from "./contrast.ts";
import { readPageStyles } from "./page-styles.ts";
import type { Declaration } from "./stylesheet.ts";
import { themeFiles, themeStylesheets } from "./theme.ts";

export type BrandValues = BrandColors;

// What each stylesheet says it is for, in the comment it opens with.
const purposes: Record<(typeof themeStylesheets)[number], string> = {
  "training-portal.css": "The theme of the training portal's pages, in light and dark modes.",
  "workshop-dashboard.css": "The theme of the workshop dashboard and its terminals, in light and dark modes.",
  "workshop-instructions.css": "The theme of the workshop instructions, in light and dark modes.",
};

// The content of each file of the Theme, by its name. `checkout` is that of
// Educates, whose own colours the brand's are measured against.
export async function draftTheme(values: BrandValues, checkout: string): Promise<Map<string, string>> {
  const { light, dark } = deriveTokens(values, await readEducates(checkout));
  const files = new Map(themeFiles.map((name) => [name, ""]));
  for (const name of themeStylesheets) {
    files.set(name, stylesheet(purposes[name], [{ [colorModesProperty]: "light dark" }, light], [dark]));
  }
  return files;
}

const accentToken = "--educates-color-accent";
const headerToken = "--educates-color-header";

// The background of the instructions' page, over that of every page.
const pageBackgrounds = ["--educates-page-background", "--educates-color-background"];
// Where links stand: on the pages and in the admonitions.
const linkBackgrounds = [
  ...pageBackgrounds,
  "--educates-admonition-note-background",
  "--educates-admonition-warning-background",
  "--educates-admonition-danger-background",
];

async function readEducates(checkout: string): Promise<Educates> {
  // The instructions' page has every token there is but the terminals', and
  // the other pages give those they share with it the same values.
  const { instructions } = await readPageStyles(checkout);
  const light = educatesColors(rootProperties(instructions, "light"));
  const dark = educatesColors(rootProperties(instructions, "dark"));
  const ink = light.colorOf("--educates-color-ink");
  return { ink: hexOf(ink.map((channel) => channel / 255)), light: light.mode, dark: dark.mode };
}

// The colours the root element's `properties` give Educates in a mode, before
// a Theme changes any but the accent.
function educatesColors(properties: Map<string, Declaration>): {
  colorOf: (token: string, accent?: string) => Rgb;
  mode: EducatesMode;
} {
  const valueOf = (token: string) => properties.get(token)?.value;
  const colorOf = (token: string, accent?: string) =>
    backgroundOf([token, ...pageBackgrounds], (name) =>
      name === accentToken && accent !== undefined ? accent : valueOf(name),
    ).channels;
  return {
    colorOf,
    mode: {
      pages: pageBackgrounds.map((token) => colorOf(token)),
      linkBackgrounds: (accent) => linkBackgrounds.map((token) => colorOf(token, accent)),
      header: valueOf(headerToken) ?? "",
      headerColor: (accent) => colorOf(headerToken, accent),
    },
  };
}

// A stylesheet which gives each group of tokens apart from the next.
function stylesheet(purpose: string, light: TokenValues[], dark: TokenValues[]): string {
  return `/* ${purpose} */\n\n${rule(":root", light)}\n${rule('[data-bs-theme="dark"]', dark)}`;
}

function rule(selector: string, groups: TokenValues[]): string {
  const blocks = groups.map((group) =>
    Object.entries(group)
      .map(([name, value]) => `  ${name}: ${value};\n`)
      .join(""),
  );
  return `${selector} {\n${blocks.filter(Boolean).join("\n")}}\n`;
}
