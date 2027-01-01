// The theme tokens, read from an Educates checkout: each one its stylesheets
// declare, and each one the dashboard reads for its terminals, some of which no
// stylesheet declares. A token added to Educates is so known here as well.

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { namedColors } from "../brand/color-names.ts";
import * as checkoutFiles from "./checkout.ts";
import { colorModesProperty, modeOf, type Mode } from "./color-modes.ts";
import type { PageKind } from "./components.ts";
import { readPageStyles } from "./page-styles.ts";
import type { Declaration } from "./stylesheet.ts";

export interface Token {
  name: string;
  // Whether its value is a colour, rather than a font, a length or the like.
  color: boolean;
  // What one of the terminals takes from it, if it is a terminal token.
  terminal?: "color" | "font-size";
  // Where Educates' stylesheets give its value in each mode.
  declarations: Record<Mode, Declaration[]>;
}

// The tokens by their names.
export interface Tokens extends Map<string, Token> {
  // The declarations each page has before a Theme's, those of Bootstrap that
  // the tokens take their values from included.
  styles: Record<PageKind, Declaration[]>;
}

export async function readTokens(checkout: string): Promise<Tokens> {
  const styles = await readPageStyles(checkout);
  const tokens: Tokens = Object.assign(new Map<string, Token>(), { styles });
  const token = (name: string): Token => {
    if (!tokens.has(name)) tokens.set(name, { name, color: false, declarations: { light: [], dark: [] } });
    return tokens.get(name)!;
  };
  for (const declaration of Object.values(styles).flat()) {
    const mode = modeOf(declaration.rule);
    if (mode && declaration.name.startsWith("--educates-") && declaration.name !== colorModesProperty) {
      token(declaration.name).declarations[mode].push(declaration);
    }
  }
  for (const [name, terminal] of await readTerminalTokens(checkout)) token(name).terminal = terminal;
  for (const token of tokens.values()) token.color = holdsColor(token, tokens);
  return tokens;
}

// The start of a value which is a colour function or a hex colour.
const colorValue = /^(?:#|(?:rgb|hsl)a?\(|(?:hwb|lab|lch|oklab|oklch|color|color-mix|light-dark)\()/i;

// Whether a token holds a colour, which Educates' own value for it tells,
// followed through the tokens it refers to.
function holdsColor({ name, terminal, declarations }: Token, tokens: Tokens, seen: string[] = []): boolean {
  if (terminal) return terminal === "color";
  return [...declarations.light, ...declarations.dark].some(({ value, reads }) => {
    if (colorValue.test(value) || namedColors.has(value.toLowerCase())) return true;
    const next = /^var\(/i.test(value) ? tokens.get(reads[0]?.name ?? "") : undefined;
    return next !== undefined && !seen.includes(next.name) && holdsColor(next, tokens, [...seen, name]);
  });
}

// The terminal tokens, from the dashboard's source, which pairs each colour
// of xterm.js's theme with its token and names the font size's on its own.
async function readTerminalTokens(checkout: string): Promise<Map<string, Token["terminal"]>> {
  const file = join(checkout, checkoutFiles.terminalTokens);
  const source = await readFile(file, "utf8");
  const colors = [...source.matchAll(/\["\w+",\s*"(--educates-terminal-[\w-]+)"\]/g)].map((match) => match[1]);
  const fontSize = /FONT_SIZE_TOKEN\s*=\s*"(--educates-terminal-[\w-]+)"/.exec(source)?.[1];
  if (colors.length === 0 || !fontSize) throw new Error(`${file} doesn't list the terminal tokens as expected`);
  return new Map([...colors.map((name) => [name, "color"] as const), [fontSize, "font-size"]]);
}
