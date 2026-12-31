// What there is to say about a save beside its diff: where the pages can still
// show another value than the one which is saved, and what else gets it.

import { isRootRule, isUnsetting, rootDeclarations, unreadDeclarations } from "../../lib/cascade.ts";
import { modeOf, type Mode } from "../../lib/color-modes.ts";
import type { Declaration, Rule } from "../../lib/stylesheet.ts";
import { pageDeclarations, type Theme } from "../../lib/theme.ts";
import { asSaved } from "../values.ts";

// A property which is saved, and what the page is to have for it in each mode it
// is saved for, undefined for nothing.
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
      if (!taken || styles.includes(taken) || (isEdited(taken, file) && modeOf(taken.rule) === mode)) return [];
      const value = isUnsetting(taken.value) ? undefined : asSaved(taken.value);
      if (value === (wanted[mode] && asSaved(wanted[mode]))) return [];
      return [`The value saved for ${name} won't show in ${mode} mode, since ${placeOf(taken)}`];
    });
    const elsewhere = unreadDeclarations(own)
      .filter((declaration) => declaration.name === name && modeOf(declaration.rule) === undefined)
      .map((declaration) => `The value saved for ${name} may not show everywhere, since ${placeOf(declaration)}`);
    return [...hiding, ...elsewhere, ...sharedNotes(name, file, before, after)];
  });

  function placeOf(declaration: Declaration): string {
    const { file: place, value, rule } = declaration;
    const line = lineBefore(declaration, before, after);
    // Of the rules which a save writes to, one for light mode can name dark mode
    // too, by a selector which none for dark mode alone outweighs.
    const reason = isEdited(declaration, file) ? "counts for more than a rule for dark mode" : "the tuner leaves alone";
    return `${place}:${line} sets it to ${value} under ${whereOf(rule)}, which ${reason}.`;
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

// The line of a declaration in the file as it is before the save, or that of its
// rule when the save adds it there. Before a rule which can keep a value from
// showing, a save adds none with the same selectors.
function lineBefore({ file, name, line, start, rule }: Declaration, before: Theme, after: Theme): number {
  const rules = ({ stylesheets }: Theme) =>
    stylesheets.get(file)?.rules.filter((other) => whereOf(other) === whereOf(rule)) ?? [];
  const was = rules(before)[rules(after).findIndex((other) => other.start === rule.start)];
  const named = ({ stylesheets }: Theme, { start }: Rule) =>
    stylesheets.get(file)!.declarations.filter((other) => other.rule.start === start && other.name === name);
  if (!was) return line;
  return (named(before, was)[named(after, rule).findIndex((other) => other.start === start)] ?? was).line;
}
