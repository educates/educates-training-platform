// What the tuner's page holds: the catalogue of the tokens, the changes made to
// them, and what is selected. The changes outlive the page, in the browser's
// storage, apart for each Theme.

import type { Mode } from "../../lib/color-modes.ts";
import type { Catalogue, CatalogueToken } from "../catalogue.ts";
import { givenValue, type Changes } from "../values.ts";

export class State {
  catalogue: Catalogue;
  changes: Changes;
  // The label of the component which is selected, if any.
  selected?: string;
  // Whether a click in a preview selects a component.
  picking = true;
  // The parts each preview is asked to show, by the preview's name.
  parts: Record<string, string[]> = {};
  #listeners: ((what: "selection" | "values") => void)[] = [];

  constructor(catalogue: Catalogue) {
    this.catalogue = catalogue;
    this.changes = storedChanges(catalogue.theme);
  }

  // Calls `listener` after each change: of the values, or of the selection and
  // what else the page shows, which can bring other tokens with it.
  listen(listener: (what: "selection" | "values") => void): void {
    this.#listeners.push(listener);
  }

  token(name: string): CatalogueToken | undefined {
    return this.catalogue.tokens.find((token) => token.name === name);
  }

  // Gives a token a value in a mode, or null for Educates' own, or undefined to
  // undo a change.
  change(token: CatalogueToken, mode: Mode, value: string | null | undefined): void {
    const { [token.name]: change = {}, ...others } = this.changes.tokens;
    const { [mode]: _, ...rest } = change;
    const changed = value === undefined || this.#isGiven(token, mode, value) ? rest : { ...rest, [mode]: value };
    this.#store({
      ...this.changes,
      tokens: Object.keys(changed).length > 0 ? { ...others, [token.name]: changed } : others,
    });
  }

  // Has the Theme offer these modes, or those its files declare for undefined.
  changeModes(modes: Mode[] | undefined): void {
    const { modes: _, ...rest } = this.changes;
    const declared = Object.values(this.catalogue.pages).every((page) => page.modes.join() === modes?.join());
    this.#store(modes === undefined || declared ? rest : { ...rest, modes });
  }

  discard(): void {
    this.#store({ tokens: {} });
  }

  // Changes what is selected or shown.
  show(what: Partial<Pick<State, "catalogue" | "selected" | "picking" | "parts">>): void {
    Object.assign(this, what);
    this.#tell("selection");
  }

  // Whether every page has the value already, from the files.
  #isGiven(token: CatalogueToken, mode: Mode, value: string | null): boolean {
    return token.pages.every((page) => {
      if (value === null) return !givenValue(this.catalogue, token, page, mode);
      const { values, own } = this.catalogue.pages[page];
      const has = values[mode][token.name];
      return has ? has.value === value && !has.fromLight : !(token.name in own[mode]) && page !== token.pages[0];
    });
  }

  #store(changes: Changes): void {
    this.changes = changes;
    const key = storageKey(this.catalogue.theme);
    if (changes.modes || Object.keys(changes.tokens).length > 0) localStorage.setItem(key, JSON.stringify(changes));
    else localStorage.removeItem(key);
    this.#tell("values");
  }

  #tell(what: "selection" | "values"): void {
    for (const listener of this.#listeners) listener(what);
  }
}

const storageKey = (theme: string) => `theme-tuner changes ${theme}`;

function storedChanges(theme: string): Changes {
  const stored = localStorage.getItem(storageKey(theme));
  return stored === null ? { tokens: {} } : JSON.parse(stored);
}
