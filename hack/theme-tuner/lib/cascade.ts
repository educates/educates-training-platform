// What a page's root element gets from its stylesheets. It uses nothing of
// Node's, so a page can load it too.

import type { Mode } from "./color-modes.ts";
import type { Declaration } from "./stylesheet.ts";

// The declaration a web browser takes for each custom property of the root
// element, in the mode the page shows, from those of its stylesheets in the
// order the page loads them. A property which is only given a keyword such as
// `initial`, which leaves it unset, is left out.
//
// A rule inside an at-rule applies only at times, so it isn't counted.
export function rootProperties(declarations: Declaration[], mode: Mode): Map<string, Declaration> {
  const taken = new Map<string, { declaration: Declaration; weight: number }>();
  for (const declaration of declarations) {
    const { name, rule, important } = declaration;
    if (!name.startsWith("--") || rule.atRules.length > 0) continue;
    const specificity = Math.max(...rule.selectors.map((selector) => rootSpecificity(selector, mode)));
    if (specificity === 0) continue;
    const weight = specificity + (important ? importantWeight : 0);
    if (weight >= (taken.get(name)?.weight ?? 0)) taken.set(name, { declaration, weight });
  }
  return new Map(
    [...taken]
      .filter(([, { declaration }]) => !/^(?:initial|inherit|unset|revert|revert-layer)$/i.test(declaration.value))
      .map(([name, { declaration }]) => [name, declaration]),
  );
}

// More than the specificity of any selector for the root element.
const importantWeight = 1000;

// The specificity of a selector which matches the root element in a mode, or 0
// for any other. It knows the ways to name the root element: `html`, `:root`
// and the attribute which holds the mode, alone or together.
function rootSpecificity(selector: string, mode: Mode): number {
  const parts = /^(html)?((?::root|\[ ?data-bs-theme ?= ?(["']?)(?:light|dark)\3 ?\])*)$/.exec(selector);
  if (!parts) return 0;
  const [, element, others] = parts;
  const modes = [...others.matchAll(/light|dark/g)].map(([name]) => name);
  if (modes.some((name) => name !== mode)) return 0;
  return (element ? 1 : 0) + 10 * (others.match(/:root|\[/g)?.length ?? 0);
}
