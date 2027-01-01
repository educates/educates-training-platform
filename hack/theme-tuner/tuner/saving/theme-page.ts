// A page as a save edits it: the stylesheet of the Theme it loads, and what its
// root element gets for a custom property from that and from Educates.
//
// Only the rules which hold a mode's values are edited, and only they are
// counted here. A value set in another rule is the author's own.

import { rootDeclarations, rootProperties, isRootRule } from "../../lib/cascade.ts";
import { colorModesProperty, declaredModes, modeOf, type Mode } from "../../lib/color-modes.ts";
import { parseStylesheet, type Declaration, type Rule, type Stylesheet } from "../../lib/stylesheet.ts";
import { withDeclaration, withoutDeclaration, withRule, withValue } from "../../lib/stylesheet-edits.ts";
import { pageDeclarations, type Theme } from "../../lib/theme.ts";
import { Refused } from "../refused.ts";
import { asSaved } from "../values.ts";

export class ThemePage {
  // The name of the stylesheet.
  readonly file: string;
  // The Theme, whose stylesheets change as they are edited. The pages of a save
  // share it, since one stylesheet can import another.
  #theme: Theme;
  // What Educates declares for the page, by the property.
  #styles: Map<string, Declaration[]>;

  constructor(theme: Theme, file: string, styles: Declaration[]) {
    this.file = file;
    this.#theme = theme;
    this.#styles = Map.groupBy(styles, ({ name }) => name);
  }

  get #sheet(): Stylesheet {
    return this.#theme.stylesheets.get(this.file) ?? parseStylesheet(this.file, Buffer.alloc(0));
  }

  // The Theme's declarations of a property which the page has, those of the
  // stylesheets it imports included.
  given(name: string): Declaration[] {
    return pageDeclarations(this.#theme, this.file).filter(
      (declaration) => declaration.name === name && !declaration.ignored && modeOf(declaration.rule) !== undefined,
    );
  }

  // What the page has for a property in a mode, or undefined for one that is
  // unset.
  value(name: string, mode: Mode): string | undefined {
    return rootProperties(this.#all(name), mode).get(name)?.value;
  }

  // Has the page offer these modes.
  declareModes(modes: Mode[]): void {
    const declared = declaredModes(pageDeclarations(this.#theme, this.file));
    if (declared?.modes.join() !== modes.join()) this.set(colorModesProperty, "light", modes.join(" "));
  }

  // Takes a property out of the rules for a mode.
  remove(name: string, mode: Mode): void {
    for (;;) {
      const declaration = this.#own(this.#sheet, name, mode)[0];
      if (!declaration) return;
      this.#replace(withoutDeclaration(this.#sheet, declaration));
    }
  }

  // Gives a property a value in a mode, in a rule for that mode, and leaves the
  // other mode what it has where it can. A new declaration follows that of the
  // property `after`, when it is in the same rule.
  //
  // Which edit does that depends on what else the stylesheet and those it
  // imports declare, so each one that could is tried, from the least to the
  // most it adds, and what the page then has is looked at.
  set(name: string, mode: Mode, wanted: string, after?: string): void {
    const written = rootDeclarations(this.#own(this.#sheet, name, mode), mode).get(name)?.value;
    const value = written !== undefined && asSaved(written) === wanted ? written : wanted;
    const taken = this.#taken(name, mode);
    const isGiven = taken !== undefined && this.given(name).includes(taken);
    if (isGiven && modeOf(taken.rule) === mode && taken.value === value) return;
    const other = mode === "light" ? "dark" : "light";
    const otherTaken = this.#taken(name, other);

    const before = this.#sheet;
    let best = { sheet: before, rank: 0 };
    let last = before;
    for (const sheet of this.#attempts(name, mode, value, isGiven && taken.important, after)) {
      last = sheet;
      this.#replace(sheet);
      const own = this.#own(sheet, name, mode).filter((declaration) => declaration.value === value);
      const isTaken = own.includes(this.#taken(name, mode)!);
      // Both modes can have had the one value until now.
      const isApart = otherTaken === taken || this.#taken(name, other)?.value === otherTaken?.value;
      const rank = own.length === 0 ? 0 : isTaken ? (isApart ? 3 : 2) : 1;
      if (rank > best.rank) best = { sheet, rank };
      if (rank === 3) break;
    }
    this.#replace(best.sheet);
    // The last attempt adds a rule of its own, and only in a stylesheet without an
    // end is that read as something else.
    const isAdded = this.#own(last, name, mode).length > this.#own(before, name, mode).length;
    if (best.rank < 2 && !isAdded) {
      throw new Refused(
        `${name} can't be added to ${this.file}, since the last rule, comment or text in it has no end. Close it first.`,
      );
    }
  }

  *#attempts(name: string, mode: Mode, value: string, important: boolean, after?: string): Generator<Stylesheet> {
    const sheet = this.#sheet;
    const own = this.#own(sheet, name, mode);
    // A value which the browser ignores is replaced too.
    const present = rootDeclarations(own, mode).get(name) ?? own.at(-1);
    if (present) {
      yield withValue(sheet, present, value);
      if (important && !present.important) yield withValue(sheet, present, `${value} !important`);
    }
    const added = { name, value, important };
    // A rule which is for something else too would give that the value as well.
    const rules = sheet.rules.filter((rule) => modeOf(rule) === mode && isRootRule(rule));
    const holds = (rule: Rule, isWanted: (name: string) => boolean) =>
      sheet.declarations.some((declaration) => declaration.rule === rule && isWanted(declaration.name));
    const rankOf = (rule: Rule) =>
      holds(rule, (name) => name === after) ? 0 : holds(rule, (name) => name.startsWith("--educates-")) ? 1 : 2;
    for (const rule of rules.toSorted((a, b) => rankOf(a) - rankOf(b))) {
      yield withDeclaration(sheet, rule, added, after);
    }
    const lightRules = sheet.rules.filter((rule) => modeOf(rule) === "light");
    yield withRule(sheet, mode, added, lightRules);
    // A rule for light mode can name dark mode too, as `:root,
    // :root[data-bs-theme="dark"]` does, which counts for more than the last one.
    if (mode === "dark") yield withRule(sheet, mode, added, lightRules, ':root[data-bs-theme="dark"]');
  }

  // The stylesheet's own declarations of a property in the rules for a mode.
  #own(sheet: Stylesheet, name: string, mode: Mode): Declaration[] {
    return sheet.declarations.filter((declaration) => declaration.name === name && modeOf(declaration.rule) === mode);
  }

  #taken(name: string, mode: Mode): Declaration | undefined {
    return rootDeclarations(this.#all(name), mode).get(name);
  }

  #all(name: string): Declaration[] {
    return [...(this.#styles.get(name) ?? []), ...this.given(name)];
  }

  #replace(sheet: Stylesheet): void {
    this.#theme.stylesheets.set(this.file, sheet);
  }
}
