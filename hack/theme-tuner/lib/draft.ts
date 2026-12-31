// A new Theme, from the values chosen for a brand.

import { deriveTokens, type BrandColors, type TokenValues } from "../brand/derive.ts";
import { colorModesProperty } from "./color-modes.ts";
import { themeFiles, themeStylesheets } from "./theme.ts";

export type BrandValues = BrandColors;

// What each stylesheet says it is for, in the comment it opens with.
const purposes: Record<(typeof themeStylesheets)[number], string> = {
  "training-portal.css": "The theme of the training portal's pages, in light and dark modes.",
  "workshop-dashboard.css": "The theme of the workshop dashboard and its terminals, in light and dark modes.",
  "workshop-instructions.css": "The theme of the workshop instructions, in light and dark modes.",
};

// The content of each file of the Theme, by its name.
export function draftTheme(values: BrandValues): Map<string, string> {
  const { light, dark } = deriveTokens(values);
  const files = new Map(themeFiles.map((name) => [name, ""]));
  for (const name of themeStylesheets) {
    files.set(name, stylesheet(purposes[name], [{ [colorModesProperty]: "light dark" }, light], [dark]));
  }
  return files;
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
