// What the tuner's page holds: the catalogue of the tokens, the changes made to
// them, and what is selected. The changes outlive the page, in the browser's
// storage, apart for each Theme and for Educates' own defaults.

import type { Mode } from "../../lib/color-modes.ts";
import type { PageKind } from "../../lib/components.ts";
import type { Catalogue, CatalogueToken } from "../catalogue.ts";
import { ChangedPage, type Changes } from "../values.ts";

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

  // A page with the changes as they are now.
  page(kind: PageKind): ChangedPage {
    return new ChangedPage(this.catalogue, this.changes, kind);
  }

  // Gives a token a value in a mode, or null for Educates' own, or undefined to
  // undo a change.
  change(token: CatalogueToken, mode: Mode, value: string | null | undefined): void {
    if (value === undefined || this.#isGiven(token, mode, value)) return this.undo(token.name, mode);
    const { tokens } = this.changes;
    this.#store({ ...this.changes, tokens: { ...tokens, [token.name]: { ...tokens[token.name], [mode]: value } } });
  }

  // Undoes the change of a token in a mode. The token can be one Educates no
  // longer has.
  undo(name: string, mode: Mode): void {
    const { [mode]: _, ...rest } = this.changes.tokens[name] ?? {};
    const tokens = { ...this.changes.tokens, [name]: rest };
    if (Object.keys(rest).length === 0) delete tokens[name];
    this.#store({ ...this.changes, tokens });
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

  // Drops the changes which were saved, and keeps those made since.
  dropSaved(saved: Changes): void {
    const { modes, tokens } = this.changes;
    const left = Object.entries(tokens).map(([name, values]) => {
      const since = Object.entries(values).filter(([mode, value]) => saved.tokens[name]?.[mode as Mode] !== value);
      return [name, Object.fromEntries(since)] as const;
    });
    this.#store({
      ...(modes && modes.join() !== saved.modes?.join() && { modes }),
      tokens: Object.fromEntries(left.filter(([, values]) => Object.keys(values).length > 0)),
    });
  }

  // Changes what is selected or shown.
  show(what: Partial<Pick<State, "catalogue" | "selected" | "picking" | "parts">>): void {
    Object.assign(this, what);
    this.#tell("selection");
  }

  // Whether every page has the value already, from the files, and for Educates'
  // own defaults every stylesheet.
  #isGiven(token: CatalogueToken, mode: Mode, value: string | null): boolean {
    if (token.places) return token.places[mode].length > 0 && token.places[mode].every((place) => place.value === value);
    return token.pages.every((kind) => {
      const page = this.page(kind);
      if (value === null) return !page.givenValue(token, mode);
      const { values, own } = page.inFiles;
      const has = values[mode][token.name];
      return has ? has.value === value && !has.fromLight : !(token.name in own[mode]) && kind !== token.pages[0];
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
