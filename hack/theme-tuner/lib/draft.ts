// A new Theme, from the values chosen for a brand.

import { hexOf } from "../brand/color.ts";
import type { Rgb } from "../brand/contrast.ts";
import { deriveTokens, type BrandColors, type Educates, type EducatesMode, type TokenValues } from "../brand/derive.ts";
import { rootProperties } from "./cascade.ts";
import { colorModesProperty, type Mode } from "./color-modes.ts";
import { backgroundOf } from "./contrast.ts";
import { readPageStyles } from "./page-styles.ts";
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

// Where links stand: on the pages and in the admonitions.
const pageBackgrounds = ["--educates-color-background", "--educates-page-background"];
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
  // The colour a token shows on the page in a mode, once the accent is
  // `accent`, or Educates' own.
  const colorIn = (mode: Mode, token: string, accent?: string): Rgb => {
    const properties = rootProperties(instructions, mode);
    return backgroundOf([token, ...pageBackgrounds.toReversed()], (name) =>
      name === "--educates-color-accent" && accent ? accent : properties.get(name)?.value,
    ).channels;
  };
  const inMode = (mode: Mode): EducatesMode => ({
    pages: pageBackgrounds.map((token) => colorIn(mode, token)),
    linkBackgrounds: (accent) => linkBackgrounds.map((token) => colorIn(mode, token, accent)),
  });
  const ink = colorIn("light", "--educates-color-ink");
  return { ink: hexOf(ink.map((channel) => channel / 255)), light: inMode("light"), dark: inMode("dark") };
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
