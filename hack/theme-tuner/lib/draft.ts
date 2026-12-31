// A new Theme, from the values chosen for a brand.

import { deriveTokens, type TokenValues } from "../brand/derive.ts";
import type { BrandValues } from "./brand-values.ts";
import { colorModesProperty, type Mode } from "./color-modes.ts";
import type { EducatesLook } from "./educates-look.ts";
import { themeFiles, themeStylesheets } from "./theme.ts";

export interface Draft {
  // The tokens the brand's values give, in each mode, with Bootstrap's
  // triplets of the two accents among them.
  tokens: Record<Mode, TokenValues>;
  // The content of each file of the Theme, by its name.
  files: Map<string, string>;
}

// The comment each stylesheet opens with.
const purposes: Record<(typeof themeStylesheets)[number], string> = {
  "training-portal.css": "The theme of the training portal's pages, in light and dark modes.",
  "workshop-dashboard.css": "The theme of the workshop dashboard and its terminals, in light and dark modes.",
  "workshop-instructions.css": "The theme of the workshop instructions, in light and dark modes.",
};

export function draftTheme(values: BrandValues, look: EducatesLook): Draft {
  const { light, dark } = deriveTokens(values, look.colors);
  // Fonts and corner radii are the same in both modes, and dark mode keeps
  // what light mode sets.
  const shapes = shapeTokens(values, look.fonts);
  const files = new Map(themeFiles.map((name) => [name, ""]));
  for (const name of themeStylesheets) {
    // The dashboard's pages are the only ones with terminals.
    const terminals = name === "workshop-dashboard.css" ? look.terminals : { light: {}, dark: {} };
    files.set(
      name,
      [
        `/* ${purposes[name]} */\n`,
        rule(":root", [{ [colorModesProperty]: "light dark" }, light, shapes, terminals.light]),
        rule('[data-bs-theme="dark"]', [dark, terminals.dark]),
      ].join("\n"),
    );
  }
  return { tokens: { light: { ...light, ...shapes }, dark }, files };
}

// Educates' own fonts follow the brand's, for the characters it lacks and for
// while it loads. The headings take the text's font unless they have their own.
function shapeTokens(values: BrandValues, fonts: string): TokenValues {
  const { font, headingFont, cardRadius, controlRadius } = values;
  return {
    ...(font && { "--educates-font-sans": `"${font}", ${fonts}` }),
    ...(headingFont && { "--educates-font-heading": `"${headingFont}", var(--educates-font-sans)` }),
    ...(cardRadius && { "--educates-radius-card": cardRadius }),
    ...(controlRadius && { "--educates-radius-control": controlRadius }),
  };
}

// A rule which sets each group of tokens apart from the next.
function rule(selector: string, groups: TokenValues[]): string {
  const blocks = groups.map((group) =>
    Object.entries(group)
      .map(([name, value]) => `  ${name}: ${value};\n`)
      .join(""),
  );
  return `${selector} {\n${blocks.filter(Boolean).join("\n")}}\n`;
}
