// What a page's root element gets from its stylesheets. It uses nothing of
// Node's, so a page can load it too.

import type { Mode } from "./color-modes.ts";
import type { Declaration, Rule } from "./stylesheet.ts";

// The declaration a web browser takes for each custom property of the root
// element, in the mode the page shows, from those of its stylesheets in the
// order the page loads them. A property which is only given a keyword such as
// `initial`, which leaves it unset, is left out.
//
// `unreadDeclarations` gives those which aren't counted. With `where`, those
// which apply wherever that rule does are counted too, so that one which isn't
// read can be looked into: those inside no at-rule but the ones it is inside,
// and those for the same part of the page.
export function rootProperties(declarations: Declaration[], mode: Mode, where?: Rule): Map<string, Declaration> {
  return new Map([...rootDeclarations(declarations, mode, where)].filter(([, { value }]) => !isUnsetting(value)));
}

// The same, with the properties which are given such a keyword.
export function rootDeclarations(declarations: Declaration[], mode: Mode, where?: Rule): Map<string, Declaration> {
  const taken = new Map<string, { declaration: Declaration; weight: number }>();
  for (const declaration of declarations) {
    const { name, rule, important, ignored } = declaration;
    if (!name.startsWith("--") || ignored) continue;
    if (rule.atRules.some((atRule, index) => atRule !== where?.atRules[index])) continue;
    const specificities = rule.selectors.map((selector) => rootSpecificity(selector, mode));
    const isForPart = specificities.every((specificity) => specificity === undefined);
    if (isForPart && where && String(rule.selectors) === String(where.selectors)) specificities.push(partSpecificity);
    const matching = specificities.filter(isNumber);
    if (matching.length === 0) continue;
    const weight = Math.max(...matching) + (important ? importantWeight : 0);
    if (weight >= (taken.get(name)?.weight ?? 0)) taken.set(name, { declaration, weight });
  }
  return new Map([...taken].map(([name, { declaration }]) => [name, declaration]));
}

// The keywords which every property takes, and which leave one of the root
// element's unset.
export const unsettingKeywords = ["initial", "inherit", "unset", "revert", "revert-layer"];

// Whether a value is one of these keywords.
export function isUnsetting(value: string): boolean {
  return unsettingKeywords.includes(value.toLowerCase());
}

// The declarations of custom properties which `rootProperties` doesn't count,
// or not everywhere they apply: those in a rule for a part of the page, in one
// inside an at-rule, which applies only at times, or in one whose selector
// isn't read here. An element they apply to can have another value than the
// root element.
export function unreadDeclarations(declarations: Declaration[]): Declaration[] {
  return declarations.filter(({ name, rule }) => name.startsWith("--") && !isRootRule(rule));
}

// Whether a rule is for the root element alone, at all times.
export function isRootRule({ atRules, selectors }: Rule): boolean {
  return atRules.length === 0 && selectors.every((selector) => rootSpecificity(selector, "light") !== undefined);
}

// More than the specificity of any selector for the root element. A part of the
// page has the root element's value only where it is given none.
const partSpecificity = 500;
const importantWeight = 1000;

// The attribute which holds the mode, with or without a mode it has to be.
const modeAttribute = String.raw`\[ ?data-bs-theme(?: ?= ?(?:"(?:light|dark)"|'(?:light|dark)'|light|dark))? ?\]`;

// The ways to name the root element which are read: `html`, `:root` and the
// attribute, alone or together, and with :not() around the attribute after
// another of them. On its own, :not() matches the elements inside too.
const rootSelector = new RegExp(`^(?!$|:not)(html)?((?::root|${modeAttribute}|:not\\( ?${modeAttribute} ?\\))*)$`);

// The specificity with which a selector matches the root element in a mode,
// false when it is for the root element in the other mode alone, or undefined
// for one which isn't read, whether it matches the root element or not.
function rootSpecificity(selector: string, mode: Mode): number | false | undefined {
  const [, wrapper, wrapped] = /^:(is|where)\( ?([^,]*?) ?\)$/.exec(selector) ?? [];
  if (wrapper) {
    const specificity = rootSpecificity(wrapped, mode);
    return wrapper === "where" && isNumber(specificity) ? 0 : specificity;
  }
  const [, element, others] = rootSelector.exec(selector) ?? [];
  if (others === undefined) return undefined;
  const conditions = [...others.matchAll(/(:not\( ?)?\[[^\]]*?(light|dark)?["']? ?\]/g)];
  const applies = conditions.every(([, not, name]) => (name === undefined || name === mode) === (not === undefined));
  return applies && (element ? 1 : 0) + 10 * [...others.matchAll(/:root|\[/g)].length;
}

function isNumber(value: unknown): value is number {
  return typeof value === "number";
}
