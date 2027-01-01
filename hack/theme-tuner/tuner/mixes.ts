// The colour mixes of Educates' stylesheets in custom properties other than the
// theme tokens, such as the shade of a primary button under the pointer. A theme
// has no token for them, so they are tuned in Educates' own defaults alone.

import { modeOf, type Mode } from "../lib/color-modes.ts";
import { readColor, splitAtCommas } from "../lib/colors.ts";
import type { Declaration, Rule } from "../lib/stylesheet.ts";

// A custom property in the rules for one thing.
export interface ScopedProperty {
  property: string;
  // What the rules are for in either mode, such as ".btn-primary", or undefined
  // for the page as a whole.
  selector?: string;
}

export interface MixedProperty extends ScopedProperty {
  // The custom properties it is mixed from.
  reads: string[];
}

// Its name among the tokens, such as ".btn-primary { --bs-btn-hover-bg }".
export function mixName({ property, selector }: ScopedProperty): string {
  return selector === undefined ? property : `${selector} { ${property} }`;
}

// The mixes which stylesheets declare, each once.
export function mixesIn(declarations: Declaration[]): MixedProperty[] {
  const mixes = declarations
    .filter(({ name, value }) => name.startsWith("--") && holdsMix(value))
    .flatMap(({ name: property, reads, rule }): MixedProperty[] => {
      const scope = scopeOf(rule);
      const isToken = scope?.selector === undefined && property.startsWith("--educates-");
      return scope && !isToken ? [{ property, selector: scope.selector, reads: reads.map(({ name }) => name) }] : [];
    });
  return mixes.filter((mix, index) => mixes.findIndex((other) => mixName(other) === mixName(mix)) === index);
}

// Whether a declaration gives a property its value in a mode.
export function isOf(scoped: ScopedProperty, mode: Mode, { name, rule }: Declaration): boolean {
  return name === scoped.property && isRuleOf(scoped, mode, rule);
}

// Whether a rule is one of those for a property's scope in a mode.
export function isRuleOf({ selector }: ScopedProperty, mode: Mode, rule: Rule): boolean {
  const scope = scopeOf(rule);
  return scope !== undefined && scope.mode === mode && scope.selector === selector;
}

// The selector of the rule for dark mode beside one for `selector`.
export function inDarkMode(selector: string): string {
  return splitAtCommas(selector).map((each) => `[data-bs-theme="dark"] ${each}`).join(", ");
}

// Whether a value is a mix alone, or a colour in place of one, rather than a
// mix in a longer value such as a shadow.
export function isColorOrMix(value: string): boolean {
  if (!/^color-mix\(/i.test(value)) return readColor(value) !== undefined;
  let depth = 0;
  const end = [...value].findIndex((character) => {
    if (character === "(") depth += 1;
    else if (character === ")") depth -= 1;
    return character === ")" && depth === 0;
  });
  return end === value.length - 1;
}

// A colour written in place of a mix counts as one, so that it can still be
// tuned.
function holdsMix(value: string): boolean {
  return /color-mix\(/i.test(value) || readColor(value) !== undefined;
}

// What a rule is for and the mode it is for, or undefined for one which applies
// only at times. One which isn't for a mode holds the values of both, as those
// for light mode do.
function scopeOf(rule: Rule): { mode: Mode; selector?: string } | undefined {
  if (rule.atRules.length > 0) return undefined;
  const mode = modeOf(rule);
  if (mode) return { mode };
  const inDark = rule.selectors.map((selector) => /^\[data-bs-theme=["']?dark["']?\] (.+)$/.exec(selector)?.[1]);
  if (inDark.every((selector) => selector !== undefined)) return { mode: "dark", selector: inDark.join(", ") };
  // A rule for both modes in one selector and for dark mode in another is for
  // neither.
  if (inDark.some((selector) => selector !== undefined)) return undefined;
  return { mode: "light", selector: rule.selectors.join(", ") };
}
