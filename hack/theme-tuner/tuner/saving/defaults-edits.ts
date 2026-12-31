// What saves the changes to Educates' own defaults. Each page loads a stylesheet
// of its own, so a value is written to every one which gives it, and to that of
// the default Theme, which applies after it.

import { readFile, realpath } from "node:fs/promises";
import { join } from "node:path";
import { themesPage } from "../../lib/checkout.ts";
import type { Mode } from "../../lib/color-modes.ts";
import type { Page } from "../../lib/components.ts";
import { valueMistakes, type Mistake } from "../../lib/mistakes.ts";
import type { Declaration, Stylesheet } from "../../lib/stylesheet.ts";
import { withDeclaration, withRule, withValue } from "../../lib/stylesheet-edits.ts";
import type { Catalogue, CatalogueToken } from "../catalogue.ts";
import { defaultsCatalogue, defaultsStylesheets, readDefaults, type Defaults } from "../defaults.ts";
import { inDarkMode, isOf, isRuleOf, type ScopedProperty } from "../mixes.ts";
import type { Sources } from "../previews.ts";
import { Refused } from "../refused.ts";
import { changedProperties, leavesTriplet, propertiesOf, type Changes } from "../values.ts";
import { followUpsOf } from "./repeated-values.ts";
import type { Edits } from "./saves.ts";

const modes = ["light", "dark"] as const;

// Gives what works out the edits, from the changes to the defaults as they are at
// the time. What there is left to do by hand is counted from now on, over every
// save.
export async function defaultsEditor({ checkout }: Sources): Promise<(changes: Changes) => Promise<Edits>> {
  const opened = defaultsCatalogue(await readDefaults(checkout));
  return (changes) => defaultsEdits(checkout, opened, changes);
}

async function defaultsEdits(checkout: string, opened: Catalogue, changes: Changes): Promise<Edits> {
  const defaults = await readDefaults(checkout);
  const catalogue = defaultsCatalogue(defaults);
  requireSavable(catalogue, changes);
  const edited = editedDefaults(defaults, catalogue, changes);
  requireNoMistakes(defaults, edited);
  const after = defaultsCatalogue(edited);
  requireShown(catalogue, changes, after);

  const isEdited = ({ file, bytes }: Stylesheet) => !bytes.equals(defaults.sheets.get(file)!.bytes);
  const written = [...edited.sheets.values()].filter(isEdited);
  for (const { file } of written) await requireInPlace(checkout, file);
  const contents = (sheets: Iterable<Stylesheet>) => new Map([...sheets].map(({ file, bytes }) => [file, bytes]));
  // The page is only looked up in, so a checkout which has none can be saved.
  const page = await readFile(join(checkout, themesPage), "utf8").catch(() => "");
  return {
    directory: checkout,
    read: contents(defaults.sheets.values()),
    written: contents(written),
    notes: [],
    followUps: followUpsOf(page, opened, after),
  };
}

function editedDefaults(defaults: Defaults, catalogue: Catalogue, changes: Changes): Defaults {
  const sheets = new Map(defaults.sheets);
  for (const token of catalogue.tokens.filter(({ name }) => name in changes.tokens)) {
    for (const page of token.pages) {
      for (const edit of editsOf(catalogue, changes, token, page)) {
        for (const file of filesOf(sheets, token, page, edit.mode)) sheets.set(file, withEdit(sheets.get(file)!, edit));
      }
    }
  }
  return { ...defaults, sheets };
}

// A value to write for a property in the rules for a mode.
interface Edit extends ScopedProperty {
  mode: Mode;
  value: string;
  // The property it is written after, when the stylesheet doesn't have it yet.
  after?: string;
}

// What the changes to a token write for a page.
function editsOf(catalogue: Catalogue, changes: Changes, token: CatalogueToken, page: Page): Edit[] {
  const changed = modes.filter((mode) => changes.tokens[token.name][mode] !== undefined);
  const { name, triplet, mix } = token;
  if (triplet === undefined) {
    return changed.map((mode) => ({ property: name, ...mix, mode, value: changes.tokens[name][mode]! }));
  }
  // A light triplet of Educates' own comes after Bootstrap's dark one, so the
  // dark one is written beside it.
  const values = catalogue.pages[page].values.dark[triplet];
  return modes
    .filter((mode) => changed.includes(mode) || (mode === "dark" && values !== undefined))
    .map((mode) => {
      const value = changedProperties(catalogue, changes, page, mode)[triplet] ?? asSaved(values.value);
      return { property: triplet, mode, value, after: name };
    });
}

// The stylesheets of a page to give a token its value in a mode: those which
// have one for that mode, or else those which have one for the other.
function filesOf(sheets: Defaults["sheets"], { name, mix }: CatalogueToken, page: Page, mode: Mode): string[] {
  const declaring = (mode: Mode) =>
    defaultsStylesheets[page].filter((file) =>
      sheets.get(file)!.declarations.some((declaration) => isOf(mix ?? { property: name }, mode, declaration)),
    );
  const files = declaring(mode);
  return files.length > 0 ? files : declaring(otherThan(mode));
}

// The stylesheet with an edit. A declaration which has the value already keeps
// its bytes.
function withEdit(sheet: Stylesheet, edit: Edit): Stylesheet {
  const { mode, value, property, selector } = edit;
  const own = ({ declarations }: Stylesheet) => declarations.filter((declaration) => isOf(edit, mode, declaration));
  if (own(sheet).length > 0) {
    return own(sheet).reduce((edited, declared, index) => {
      return asSaved(declared.value) === value ? edited : withValue(edited, own(edited)[index], value);
    }, sheet);
  }

  const added = { name: property, value, important: false };
  const rules = sheet.rules.filter((rule) => isRuleOf(edit, mode, rule));
  const inRules = sheet.declarations.filter(({ rule }) => rules.includes(rule));
  const before = [edit.after, ...precedingNames(sheet, edit)];
  const place = before.map((name) => inRules.find((declaration) => declaration.name === name)).find((found) => found);
  const rule = place?.rule ?? rules.at(-1);
  if (rule) return withDeclaration(sheet, rule, added, place?.name);
  const lightRules = sheet.rules.filter((rule) => isRuleOf(edit, "light", rule));
  return withRule(sheet, mode, added, lightRules, selector && (mode === "dark" ? inDarkMode(selector) : selector));
}

// The properties before one in its rule for the other mode, the nearest first.
function precedingNames({ declarations }: Stylesheet, edit: Edit): string[] {
  const other = declarations.find((declaration) => isOf(edit, otherThan(edit.mode), declaration));
  const isBefore = ({ rule, start }: Declaration) => rule === other?.rule && start < other.start;
  return declarations.filter(isBefore).map(({ name }) => name).reverse();
}

function otherThan(mode: Mode): Mode {
  return mode === "light" ? "dark" : "light";
}

function requireSavable(catalogue: Catalogue, changes: Changes): void {
  const entries = Object.entries(changes.tokens);
  if (changes.modes || entries.some(([, values]) => Object.values(values).includes(null))) {
    throw new Refused("Only a Theme has modes to choose, and values to put back to Educates' own.", 400);
  }
  for (const [name, values] of entries) {
    const token = catalogue.tokens.find((token) => token.name === name);
    if (!token) {
      const known = "one of Educates' theme tokens, or of the mixes the tuner edits";
      throw new Refused(`${name} isn't ${known}, so undo its change.`);
    }
    if (Object.values(token.places!).every((places) => places.length === 0)) {
      throw new Refused(`No stylesheet of Educates gives ${name} a value, so there is none to change.`);
    }
    for (const page of token.pages) {
      const left = modes.find((mode) => leavesTriplet(catalogue, changes, token, page, mode));
      if (!left) continue;
      const reason = `it is saved as Bootstrap's ${token.triplet}, which takes an opaque colour the tuner can read`;
      throw new Refused(`${name} can't be ${values[left]} in ${left} mode, since ${reason}.`);
    }
  }
}

// Refuses changes which would leave the stylesheets with a mistake that breaks a
// Theme too, such as a reference to a token there isn't.
function requireNoMistakes(before: Defaults, after: Defaults): void {
  const textsOf = ({ sheets, tokens }: Defaults) =>
    valueMistakes(sheets.values(), tokens).map(({ file, message }: Mistake) => `${file}: ${message}`);
  const known = textsOf(before);
  const added = textsOf(after).filter((text) => !known.includes(text));
  if (added.length > 0) throw new Refused(`These changes would break Educates' own pages:\n${added.join("\n")}`);
}

// Refuses changes which the pages wouldn't show, as where another rule wins over
// those which hold the values.
function requireShown(catalogue: Catalogue, changes: Changes, after: Catalogue): void {
  for (const page of Object.keys(after.pages) as Page[]) {
    for (const mode of modes) {
      const wanted = propertiesOf(catalogue, changes, page, mode);
      for (const [name, { value, file, line }] of Object.entries(after.pages[page].values[mode])) {
        if (asSaved(value) === asSaved(wanted(name) ?? "")) continue;
        const reason = `${file}:${line} would still set it to ${value}. Change that by hand first`;
        throw new Refused(`${name} can't be saved as ${wanted(name)} in ${mode} mode, since ${reason}.`);
      }
    }
  }
}

// A value as a save writes it. A triplet which is there already, such as
// Bootstrap's, can have other spaces.
function asSaved(value: string): string {
  return /^[\d.]+(?:\s*,\s*[\d.]+){2}$/.test(value) ? value.split(/\s*,\s*/).join(", ") : value;
}

async function requireInPlace(checkout: string, file: string): Promise<void> {
  if ((await realpath(join(checkout, file))) === join(await realpath(checkout), file)) return;
  throw new Refused(`${file} is reached through a symbolic link, so the tuner doesn't write to it.`);
}
