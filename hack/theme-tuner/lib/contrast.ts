// The contrast of a pair of the component map, from the values a page gives its
// theme tokens. It uses nothing of Node's, so a page can load it too.

import { isUnsetting } from "./cascade.ts";
import { colorProblem } from "./color-syntax.ts";
import { contrastRatio, over, readColor, splitAtCommas, type Color } from "./colors.ts";
import type { Pair, PairColor } from "./components.ts";
import { isTerminalColor, terminalDefaults } from "./terminal-values.ts";

// The least contrast at which text of any size is readable, as the Web Content
// Accessibility Guidelines have it
// (https://www.w3.org/TR/WCAG22/#contrast-minimum).
export const readableContrast = 4.5;

// Gives the value of a custom property as it is written, or undefined for one
// the page leaves unset.
export type Properties = (name: string) => string | undefined;

// The ratio, or why it can't be told, such as "--example isn't set".
export type Contrast = { ratio: number } | { unknown: string };

// The token which a colour of a pair is, or is mixed from.
export const tokenOf = (color: PairColor): string => (typeof color === "string" ? color : color.token);

// What a colour of a pair is called: its token, or the mix as it is written in a
// stylesheet.
export function nameOf(color: PairColor): string {
  if (typeof color === "string") return color;
  const rest = color.rest.startsWith("--") ? `var(${color.rest})` : color.rest;
  return `color-mix(in srgb, var(${color.token}) ${color.percent}%, ${rest})`;
}

// Text and backgrounds which are transparent in part are laid over what is
// under them.
export function contrastOf(pair: Pair, properties: Properties): Contrast {
  try {
    const text = colorOf(pair.text, properties);
    const background = backgroundOf(pair.background, properties);
    return { ratio: contrastRatio(over(text, background), background) };
  } catch (error) {
    if (error instanceof UnknownColor) return { unknown: error.message };
    throw error;
  }
}

// The colour a page gives a token, or undefined when it can't be told.
export function tokenColor(token: string, properties: Properties): Color | undefined {
  try {
    return colorOf(token, properties);
  } catch (error) {
    if (error instanceof UnknownColor) return undefined;
    throw error;
  }
}

// The value a web browser has for a custom property of the page, which is what
// its scripts read, or why it has none.
export function resolvedValue(name: string, properties: Properties): { value: string } | { unset: string } {
  try {
    return { value: withoutReferences(`var(${name})`, properties).trim() };
  } catch (error) {
    if (error instanceof UnknownColor) return { unset: error.message };
    throw error;
  }
}

class UnknownColor extends Error {}

// A property whose value leads back to it.
class Circular extends UnknownColor {
  // How many properties were being replaced before the one it leads back to. That
  // one and those after it are the circle.
  readonly outside: number;

  constructor(message: string, outside: number) {
    super(message);
    this.outside = outside;
  }
}

// The colour of the first of these backgrounds, laid over the next where it is
// transparent, and so on. It throws when it can't be told.
export function backgroundOf([first, ...under]: PairColor[], properties: Properties): Color {
  const color = colorOf(first, properties);
  if (color.alpha === 1) return color;
  if (under.length === 0) throw new UnknownColor(`${nameOf(first)} is transparent, and what is under it isn't the page's`);
  return over(color, backgroundOf(under, properties));
}

function colorOf(color: PairColor, properties: Properties): Color {
  if (typeof color === "string") return readable(color, tokenValue(color, properties));
  // A token which can't be read is the reason that its mix can't.
  colorOf(color.token, properties);
  return readable(nameOf(color), withoutReferences(nameOf(color), properties));
}

// The colour a value gives, where `name` is what has it.
function readable(name: string, value: string): Color {
  const color = readColor(value);
  if (color) return color;
  if (value.trim() === "") throw new UnknownColor(`${name} is blank`);
  const isWritten = colorProblem(value) === undefined;
  throw new UnknownColor(`${name} is ${value}, which isn't a colour${isWritten ? " the theme tuner can read" : ""}`);
}

function tokenValue(token: string, properties: Properties): string {
  const terminalDefault = terminalDefaults.get(token);
  if (terminalDefault) return terminalValue(token, terminalDefault, properties);
  return withoutReferences(`var(${token})`, properties);
}

// The terminals take a colour as it is written, once its references are
// replaced, and keep their own where none is given.
function terminalValue(token: string, terminalDefault: string, properties: Properties): string {
  const given = properties(token) === undefined ? "" : withoutReferences(`var(${token})`, properties);
  const value = given.trim() || terminalDefault;
  if (!isTerminalColor(value)) throw new UnknownColor(`${token} is ${value}, which the terminals can't read`);
  return value;
}

// A value with each var() in it replaced by the value of the property it names,
// or by its fallback when that has none. `within` names the properties whose
// values are being replaced.
//
// A property in a circle of references has no value, whatever fallbacks these
// have, while a reference to it from outside the circle takes its own. So every
// reference is followed, even after one which can't be replaced: each can show
// that the property is in a circle.
function withoutReferences(value: string, properties: Properties, within: string[] = []): string {
  const problems: UnknownColor[] = [];
  let made = "";
  let rest = value;
  for (let start = reference.exec(rest); start; start = reference.exec(rest)) {
    const from = start.index + start[0].length;
    const to = closingBracket(rest, from);
    made += rest.slice(0, start.index);
    try {
      made += referredTo(splitAtCommas(rest.slice(from, to)), properties, within);
    } catch (error) {
      if (!(error instanceof UnknownColor)) throw error;
      problems.push(error);
    }
    rest = rest.slice(to + 1);
  }
  const [widest] = problems.filter((problem) => isInside(problem, within)).toSorted((a, b) => a.outside - b.outside);
  if (problems.length > 0) throw widest ?? problems[0];
  return made + rest;
}

const reference = /(?<![\w#@-])var\(/i;

// Whether the property whose value is being replaced is in the circle.
function isInside(problem: unknown, within: string[]): problem is Circular {
  return problem instanceof Circular && problem.outside < within.length;
}

// What a var() gives, by what is between its brackets.
function referredTo([name, ...fallback]: string[], properties: Properties, within: string[]): string {
  try {
    return valueWithoutReferences(name, properties, within);
  } catch (error) {
    if (!(error instanceof UnknownColor) || isInside(error, within) || fallback.length === 0) throw error;
    return withoutReferences(fallback.join(", "), properties, within);
  }
}

// A property has no value either when a reference in its own can't be replaced.
function valueWithoutReferences(name: string, properties: Properties, within: string[]): string {
  if (within.includes(name)) throw new Circular(`${name} refers to itself`, within.indexOf(name));
  const own = properties(name);
  if (own === undefined) throw new UnknownColor(`${name} isn't set`);
  const value = withoutReferences(own, properties, [...within, name]);
  // Such a keyword can come from a fallback.
  if (isUnsetting(value.trim())) throw new UnknownColor(`${name} is ${value.trim()}`);
  return value;
}

// The index of the bracket which closes the one before `from`, or the end of
// the text, where a web browser closes what is left open.
function closingBracket(text: string, from: number): number {
  let depth = 1;
  for (let index = from; index < text.length; index += 1) {
    if (text[index] === "(") depth += 1;
    else if (text[index] === ")") depth -= 1;
    if (depth === 0) return index;
  }
  return text.length;
}
