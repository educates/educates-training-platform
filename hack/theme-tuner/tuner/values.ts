// What the pages have once the changes made in the tuner are counted in. It
// uses nothing of Node's, so that the tuner's page and its server agree on it.

import { colorModesProperty, inEachMode, modes, type Mode } from "../lib/color-modes.ts";
import { colorProblem } from "../lib/color-syntax.ts";
import { comparableColor, readColor } from "../lib/colors.ts";
import type { PageKind } from "../lib/components.ts";
import { resolvedValue, tokenColor, type Properties } from "../lib/contrast.ts";
import type { Catalogue, CatalogueToken, PageCatalogue, PageValue } from "./catalogue.ts";

// The changes made to a Theme which its files don't have yet.
export interface Changes {
  // The modes it offers, when they are changed.
  modes?: Mode[];
  // The new value of a token in each mode, by the token's name. Null puts it
  // back to Educates' own. A token which isn't a colour has one value for both
  // modes, under light, unless the Theme gives it a dark one of its own.
  tokens: Record<string, Partial<Record<Mode, string | null>>>;
}

// The values which the changes give a page.
interface ChangedValues {
  // That of each custom property, in each mode.
  properties: Record<Mode, Record<string, string>>;
  // The accents whose triplet has to follow them in a mode, and can't.
  left: Record<Mode, Set<string>>;
}

// One kind of page, with the changes counted in.
export class ChangedPage {
  readonly catalogue: Catalogue;
  readonly changes: Changes;
  readonly kind: PageKind;
  // What the files give the page, without the changes.
  readonly inFiles: PageCatalogue;
  #changed?: ChangedValues;

  constructor(catalogue: Catalogue, changes: Changes, kind: PageKind) {
    this.catalogue = catalogue;
    this.changes = changes;
    this.kind = kind;
    this.inFiles = catalogue.pages[kind];
  }

  get offeredModes(): Mode[] {
    return this.changes.modes ?? this.inFiles.modes;
  }

  // What the Theme's files give the page for a token in a mode, or for the
  // triplet which Educates' own value of the token follows, or undefined when
  // they give neither.
  givenValue({ name, triplet }: CatalogueToken, mode: Mode): PageValue | undefined {
    const values = this.inFiles.values[mode];
    return [values[name], triplet && values[triplet]].find((value) => value && value.by === "theme") || undefined;
  }

  // The value which the changes give a token in a mode, null for Educates' own,
  // or undefined when they leave the page as it is.
  changeFor(token: CatalogueToken, mode: Mode): string | null | undefined {
    if (!token.pages.includes(this.kind)) return undefined;
    const change = this.changes.tokens[token.name] ?? {};
    if (mode === "light" || change.dark !== undefined) return change[mode];
    if (this.catalogue.opened === "defaults") return this.darkFollowsLight(token) ? change.light : undefined;
    const given = this.givenValue(token, "dark");
    if (given && !given.fromLight) return undefined;
    if (this.darkFollowsLight(token)) return change.light;
    const { [token.name]: direct, [token.triplet ?? ""]: triplet } = this.inFiles.values.dark;
    // Other modes ask for a dark value only where the files have none.
    const isKept = given?.leftAlone || direct?.hidden !== undefined || triplet?.hidden !== undefined;
    if (change.light === undefined && (!this.changes.modes || !given || isKept)) return undefined;
    const ofOthers = change.light === null ? undefined : this.#darkValueOfAny(token);
    const value = ruleValue(direct, triplet) ?? ofOthers;
    // A save can have written Educates' own value out.
    return value === undefined || value === this.inFiles.own.dark[token.name]?.value ? null : value;
  }

  // Whether the dark mode has the light value of a token which is given no dark
  // one. It doesn't for a colour of a Theme with both modes, which is given a
  // dark value beside the light one: that of a rule for dark mode which didn't
  // show, that of the Theme's other stylesheets, or else Educates' own.
  // Educates' own defaults have what their stylesheets say.
  darkFollowsLight(token: CatalogueToken): boolean {
    if (this.catalogue.opened === "defaults") return this.inFiles.values.dark[token.name]?.fromLight === true;
    return token.holds !== "color" || this.offeredModes.length === 1;
  }

  // The value of each custom property which the changes set on the page's root
  // element in a mode, or "" for one they leave unset. A mix in a rule for part
  // of the page is among them, by its name.
  changedProperties(mode: Mode): Readonly<Record<string, string>> {
    return this.#changedValues().properties[mode];
  }

  // The custom properties of the page's root element in a mode, with the
  // changes.
  properties(mode: Mode): Properties {
    return this.#propertiesWith(this.changedProperties(mode), mode);
  }

  // Whether the triplet of an accent stays as it is in a mode although it has to
  // follow the accent. That is so for a colour the tool can't read itself, such
  // as lab(), since a triplet is worked out by the tuner's page and its server
  // alike, and in Educates' own defaults for one which isn't opaque.
  leavesTriplet({ name, triplet }: CatalogueToken, mode: Mode): boolean {
    return triplet !== undefined && this.#changedValues().left[mode].has(name);
  }

  // The dark value which one of the Theme's stylesheets gives a token, and which
  // another can be given too. One that ends with its stylesheet, inside a
  // bracket, can't be written elsewhere.
  #darkValueOfAny(token: CatalogueToken): string | undefined {
    for (const kind of token.pages) {
      const page = new ChangedPage(this.catalogue, this.changes, kind);
      const given = page.givenValue(token, "dark");
      if (!given || given.fromLight || valueProblem(given.value)) continue;
      return given === page.inFiles.values.dark[token.name] ? given.value : `rgb(${given.value})`;
    }
    return undefined;
  }

  // A triplet follows its accent, since classes such as `bg-primary` read it.
  // Once the changes give one of the two another value in a mode, it has to be
  // the accent's colour in every mode the page offers: a new light triplet holds
  // in dark mode too, and the files can lack one beside an accent. Where they
  // change neither, one which is apart from its accent is the author's own.
  #changedValues(): ChangedValues {
    if (this.#changed) return this.#changed;
    const { own } = this.inFiles;
    const properties = inEachMode((mode) => {
      const changed: Record<string, string> = {};
      if (this.changes.modes) changed[colorModesProperty] = this.changes.modes.join(" ");
      for (const token of this.catalogue.tokens) {
        const change = this.changeFor(token, mode);
        if (change === undefined) continue;
        changed[token.name] = change ?? own[mode][token.name]?.value ?? "";
        if (token.triplet && change === null) changed[token.triplet] = own[mode][token.triplet]?.value ?? "";
      }
      return changed;
    });
    this.#changed = { properties, left: inEachMode(() => new Set()) };
    const accents = this.catalogue.tokens.filter((token) => token.triplet && token.pages.includes(this.kind));
    // The colour of one accent can come from the triplet of another, so each is
    // looked at again once the others have theirs.
    for (const _ of accents) for (const token of accents) this.#followAccent(token, this.#changed);
    // Educates' own accents take their value from the triplets, so that there
    // these are all that changes.
    if (this.catalogue.opened === "defaults") {
      for (const { name } of accents) for (const mode of modes) delete properties[mode][name];
    }
    return this.#changed;
  }

  // Gives an accent's triplet its colour, in the values changed so far.
  #followAccent(token: CatalogueToken, { properties, left }: ChangedValues): void {
    const { name } = token;
    const triplet = token.triplet!;
    const to = inEachMode((mode) => this.changeFor(token, mode));
    const before = inEachMode((mode) => this.#propertiesWith({}, mode));
    const after = inEachMode((mode) => this.#propertiesWith(properties[mode], mode));
    const isMoved = inEachMode(
      (mode) =>
        typeof to[mode] === "string" ||
        shownAs(name, before[mode]) !== shownAs(name, after[mode]) ||
        tripletAs(triplet, before[mode]) !== tripletAs(triplet, after[mode]),
    );
    const offered = this.offeredModes;
    const isGiven = (mode: Mode) => typeof to[mode] === "string";
    if (!modes.some((mode) => isMoved[mode] && (offered.includes(mode) || isGiven(mode)))) return;
    // Educates' own value follows the triplet by itself.
    const following = modes.filter((mode) => to[mode] !== null && (offered.includes(mode) || isMoved[mode]));
    const colors = inEachMode((mode) => {
      const color = tokenColor(name, after[mode]);
      // The defaults have no place for an opacity.
      return this.catalogue.opened === "defaults" && color && color.alpha < 1 ? undefined : color;
    });
    for (const mode of following) if (!colors[mode]) left[mode].add(name);
    for (const mode of following) {
      const color = colors[mode];
      // A mode that isn't offered only matters for what the offered one has of
      // it.
      const isUseless = !isGiven(mode) && !offered.includes(mode) && offered.some((other) => left[other].has(name));
      if (!color || isUseless) continue;
      if (isGiven(mode) || tripletAs(triplet, after[mode]) !== comparableColor({ ...color, alpha: 1 })) {
        properties[mode][triplet] = color.channels.map(Math.round).join(", ");
      }
    }
  }

  #propertiesWith(changed: Readonly<Record<string, string>>, mode: Mode): Properties {
    const { [mode]: values } = this.inFiles.values;
    return (name) => (name in changed ? changed[name] || undefined : values[name]?.value);
  }
}

// The value of a stylesheet's own rules for dark mode, for a token whose light
// value wins over it.
function ruleValue(direct?: PageValue, triplet?: PageValue): string | undefined {
  if (direct?.hidden !== undefined) return direct.hidden;
  const channels = triplet?.by === "theme" && !triplet.fromLight ? triplet.value : triplet?.hidden;
  return channels && `rgb(${channels})`;
}

// What tells a token's colour on a page from another: the colour, or the value
// where the tool can't read one.
function shownAs(name: string, properties: Properties): string {
  const color = tokenColor(name, properties);
  return color ? comparableColor(color) : JSON.stringify(resolvedValue(name, properties));
}

// The same for the colour which a triplet has the channels of.
function tripletAs(triplet: string, properties: Properties): string | undefined {
  const resolved = resolvedValue(triplet, properties);
  const color = "value" in resolved ? readColor(`rgb(${resolved.value})`) : undefined;
  return color && comparableColor(color);
}

// A value as a save writes it. A triplet which is there already, such as
// Bootstrap's, can have other spaces.
export function asSaved(value: string): string {
  return /^[\d.]+(?:\s*,\s*[\d.]+){2}$/.test(value) ? value.split(/\s*,\s*/).join(", ") : value;
}

const closers: Record<string, string> = { "(": ")", "[": "]", "{": "}" };

// The strings, unquoted addresses and escapes of a value, each whole, the start
// of a comment, and every other character by itself. The start of a string or an
// address which has no end is a piece by itself too.
const valuePieces = new RegExp(
  [
    String.raw`/\*`,
    String.raw`"(?:[^"\\\n\r\f]|\\[^])*"`,
    String.raw`'(?:[^'\\\n\r\f]|\\[^])*'`,
    String.raw`(?<![\w-])url\(\s*(?!["'\s])(?:(?:[^"'()\\\s]|\\[^\n\r\f])*\s*\))?`,
    String.raw`\\[^\n\r\f]`,
    "[^]",
  ].join("|"),
  "gi",
);

// Why a text can't be the value of a custom property, to follow "since", or
// undefined when it can. Written into a stylesheet, one which can't would end
// its declaration early, or run on into what follows it. The rule is that of CSS
// Syntax Module Level 3
// (https://www.w3.org/TR/css-syntax-3/#typedef-declaration-value), for a value
// on one line and without comments.
export function valueProblem(value: string): string | undefined {
  if (value.trim() === "") return "it is blank";
  if (/[\n\r\f]/.test(value)) return "it is on more than one line";
  if (/[^\P{Cc}\t]/u.test(value) || !value.isWellFormed()) return "it has a character in it which isn't text";
  const open: string[] = [];
  for (const [piece] of value.matchAll(valuePieces)) {
    if (Object.hasOwn(closers, piece)) open.push(piece);
    else if (piece === ")" || piece === "]" || piece === "}") {
      if (closers[open.pop() ?? ""] !== piece) return `it has a ${piece} with nothing to close`;
    } else if ((piece === ";" || piece === "!") && open.length === 0) return `a value can't have a ${piece} in it`;
    else if (piece === '"' || piece === "'") return `it has a ${piece} which isn't closed`;
    else if (piece === "/*") return "it has a comment in it";
    else if (piece === "\\") return "it has a \\ with nothing after it";
    else if (/^url\([^)]*$/i.test(piece)) return "it has a url() which isn't closed, or needs quotes";
  }
  return open.length > 0 ? `it has a ${open.at(-1)} which isn't closed` : undefined;
}

// Why a text can't be the value of a token, in the same way.
export function tokenValueProblem(value: string, holds: CatalogueToken["holds"]): string | undefined {
  return valueProblem(value) ?? (holds === "color" ? colorProblem(value) : undefined);
}
