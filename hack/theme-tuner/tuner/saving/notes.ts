// What there is to say about a save beside its diff: where the pages can still
// show another value than the one which is saved, and what else gets it.

import { isRootRule, isUnsetting, rootDeclarations, unreadDeclarations } from "../../lib/cascade.ts";
import { modeOf, type Mode } from "../../lib/color-modes.ts";
import type { Declaration, Rule } from "../../lib/stylesheet.ts";
import { pageDeclarations, type Theme } from "../../lib/theme.ts";

// A property which is saved, and what the page is to have for it in each of the
// modes it offers, undefined for nothing.
export interface SavedProperty {
  name: string;
  wanted: Partial<Record<Mode, string | undefined>>;
}

// The notes on what is saved to `file`, the stylesheet of a page to which
// Educates gives `styles`. The Theme is given as it is before the save and
// after it.
export function notesOn(
  saved: SavedProperty[],
  file: string,
  styles: Declaration[],
  { before, after }: Record<"before" | "after", Theme>,
): string[] {
  const own = pageDeclarations(before, file);
  const all = [...styles, ...pageDeclarations(after, file)];
  return saved.flatMap(({ name, wanted }) => {
    const named = all.filter((declaration) => declaration.name === name);
    const hiding = (Object.keys(wanted) as Mode[]).flatMap((mode) => {
      const taken = rootDeclarations(named, mode).get(name);
      if (!taken || styles.includes(taken) || isEdited(taken, file)) return [];
      if ((isUnsetting(taken.value) ? undefined : taken.value) === wanted[mode]) return [];
      return [`The value saved for ${name} won't show in ${mode} mode, since ${placeOf(taken)}`];
    });
    const elsewhere = unreadDeclarations(own)
      .filter((declaration) => declaration.name === name && modeOf(declaration.rule) === undefined)
      .map((declaration) => `The value saved for ${name} may not show everywhere, since ${placeOf(declaration)}`);
    return [...hiding, ...elsewhere, ...sharedNotes(name, file, before, after)];
  });

  function placeOf(declaration: Declaration): string {
    const { line, value, rule } = asBefore(declaration, before, after);
    return `${declaration.file}:${line} sets it to ${value} under ${whereOf(rule)}, which the tuner leaves alone.`;
  }
}

// The notes on the rules of a stylesheet which hold a saved property for the
// page and for something else too, where the save changes them. It never adds to
// such a rule.
function sharedNotes(name: string, file: string, before: Theme, after: Theme): string[] {
  const shared = ({ stylesheets }: Theme) =>
    (stylesheets.get(file)?.declarations ?? []).filter(
      ({ name: other, rule }) => other === name && modeOf(rule) !== undefined && !isRootRule(rule),
    );
  const kept = shared(after).map(({ value, rule }) => `${whereOf(rule)} ${value}`);
  return shared(before)
    .filter(({ value, rule }) => !kept.includes(`${whereOf(rule)} ${value}`))
    .map(({ line, rule }) => {
      const others = rule.selectors.filter((selector) => !isRootRule({ ...rule, selectors: [selector] }));
      const names = new Intl.ListFormat("en-GB").format(others);
      return `${file}:${line} sets ${name} for ${names} too, so what is saved is for ${others.length > 1 ? "them" : "it"} as well.`;
    });
}

// What a rule is for, with the at-rules around it.
export function whereOf({ atRules, selectors }: Rule): string {
  return [...atRules, selectors.join(", ")].filter(Boolean).join(" ");
}

function isEdited(declaration: Declaration, file: string): boolean {
  return declaration.file === file && modeOf(declaration.rule) !== undefined;
}

// A declaration which a save left alone, as it stands in the file before the
// save, where it can be on another line.
function asBefore(declaration: Declaration, before: Theme, after: Theme): Declaration {
  const leftAlone = (theme: Theme) =>
    theme.stylesheets.get(declaration.file)?.declarations.filter(({ rule }) => modeOf(rule) === undefined) ?? [];
  const index = leftAlone(after).findIndex(({ start }) => start === declaration.start);
  return leftAlone(before)[index] ?? declaration;
}
