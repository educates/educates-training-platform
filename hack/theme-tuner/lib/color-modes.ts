// The light and dark modes a Theme offers, and the rules which hold the values
// for each.

import type { Declaration, Rule } from "./stylesheet.ts";

export type Mode = "light" | "dark";

// The property a Theme declares its modes with, on :root of each stylesheet.
export const colorModesProperty = "--educates-color-modes";

// The mode whose values a rule holds, or undefined for any other rule.
// A page's values are on :root, and those of its dark mode on
// [data-bs-theme="dark"], alone or with the root element named beside it.
// A rule inside an at-rule applies only at times, so it holds neither.
export function modeOf(rule: Rule): Mode | undefined {
  if (rule.atRules.length > 0) return undefined;
  // A space outside the brackets makes it a rule for an element of the page.
  const selectors = rule.selectors.map((selector) => selector.replace(/\[[^\]]*\]/g, (text) => text.replace(/["' ]/g, "")));
  if (selectors.includes(":root")) return "light";
  if (selectors.some((selector) => /^(?::root|html)?\[data-bs-theme=dark\]$/.test(selector))) return "dark";
  return undefined;
}

// The modes a page offers, from the declarations its stylesheet gives it, or
// undefined when none is there to say. The value is read as the pages read it:
// the modes in either order, quoted or not, and light alone for a value which
// names neither.
export function declaredModes(declarations: Declaration[]): { modes: Mode[]; declaration: Declaration } | undefined {
  const declaration = declarations.findLast(
    ({ name, value, rule }) => name === colorModesProperty && value !== "" && modeOf(rule) === "light",
  );
  if (!declaration) return undefined;
  const words = declaration.value.toLowerCase().split(/["'\s,]+/);
  const modes = (["light", "dark"] as const).filter((mode) => words.includes(mode));
  return { modes: modes.length > 0 ? modes : ["light"], declaration };
}
