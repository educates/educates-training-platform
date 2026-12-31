// A new Theme, from the values chosen for a brand.

import { hexOf } from "../brand/color.ts";
import { deriveTokens, type BrandColors, type Educates, type TokenValues } from "../brand/derive.ts";
import { rootProperties } from "./cascade.ts";
import { colorModesProperty } from "./color-modes.ts";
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

async function readEducates(checkout: string): Promise<Educates> {
  // The instructions' page has every token there is but the terminals', and
  // the other pages give those they share with it the same values.
  const { instructions } = await readPageStyles(checkout);
  const light = rootProperties(instructions, "light");
  const { channels } = backgroundOf(["--educates-color-ink", "--educates-color-background"], (name) => light.get(name)?.value);
  return { ink: hexOf(channels.map((channel) => channel / 255)) };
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
