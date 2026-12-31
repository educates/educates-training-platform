// The contrast of a pair of the component map, from the values a page gives its
// theme tokens. It uses nothing of Node's, so a page can load it too.

import { colorProblem } from "./color-syntax.ts";
import { contrastRatio, over, readColor, splitAtCommas, type Color } from "./colors.ts";
import type { Pair } from "./components.ts";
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

// A property whose value leads back to it, which has none, whatever fallback a
// reference on the way has.
class Circular extends UnknownColor {}

// The colour of the first of these backgrounds, laid over the next where it is
// transparent, and so on. It throws when it can't be told.
export function backgroundOf([token, ...under]: string[], properties: Properties): Color {
  const color = colorOf(token, properties);
  if (color.alpha === 1) return color;
  if (under.length === 0) throw new UnknownColor(`${token} is transparent, and what is under it isn't the page's`);
  return over(color, backgroundOf(under, properties));
}

function colorOf(token: string, properties: Properties): Color {
  const terminalDefault = terminalDefaults.get(token);
  const value = terminalDefault
    ? terminalValue(token, terminalDefault, properties)
    : withoutReferences(`var(${token})`, properties);
  const color = readColor(value);
  if (!color) {
    if (value.trim() === "") throw new UnknownColor(`${token} is blank`);
    const isWritten = colorProblem(value) === undefined;
    throw new UnknownColor(`${token} is ${value}, which isn't a colour${isWritten ? " the theme tuner can read" : ""}`);
  }
  return color;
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
function withoutReferences(value: string, properties: Properties, within: string[] = []): string {
  const start = /(?<![\w#@-])var\(/i.exec(value);
  if (!start) return value;
  const from = start.index + start[0].length;
  const to = closingBracket(value, from);
  const [name, ...fallback] = splitAtCommas(value.slice(from, to));
  let replaced: string;
  try {
    replaced = valueWithoutReferences(name, properties, within);
  } catch (error) {
    const hasNone = error instanceof UnknownColor && !(error instanceof Circular);
    if (!hasNone || fallback.length === 0) throw error;
    replaced = withoutReferences(fallback.join(", "), properties, within);
  }
  return value.slice(0, start.index) + replaced + withoutReferences(value.slice(to + 1), properties, within);
}

// A property has no value either when a reference in its own can't be replaced.
function valueWithoutReferences(name: string, properties: Properties, within: string[]): string {
  if (within.includes(name)) throw new Circular(`${name} refers to itself`);
  const own = properties(name);
  if (own === undefined) throw new UnknownColor(`${name} isn't set`);
  return withoutReferences(own, properties, [...within, name]);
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
