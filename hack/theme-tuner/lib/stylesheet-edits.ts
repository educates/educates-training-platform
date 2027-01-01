// Edits of a stylesheet, each of which leaves every byte it isn't about as it
// was. Each gives the stylesheet read again from its new bytes, so that what an
// edit made of it can be checked before the next one.

import type { Mode } from "./color-modes.ts";
import { parseStylesheet, type Declaration, type Rule, type Stylesheet } from "./stylesheet.ts";

export interface NewDeclaration {
  name: string;
  value: string;
  important: boolean;
}

// The selector of a rule made for a mode's values.
const selectorFor: Record<Mode, string> = { light: ":root", dark: '[data-bs-theme="dark"]' };

// A comment, up to where it first ends.
const comment = String.raw`/\*[^*]*\*+(?:[^/*][^*]*\*+)*/`;

// The rest of a line when it holds nothing but comments and white space. A
// comment can end on a later line.
const restOfLine = String.raw`(?:[ \t]*${comment})*[ \t]*(?=\r?\n|$)`;

// What a new rule or import can't go before: a byte order mark and a @charset,
// which only count at the start of the file. A comment on the file as a whole,
// which a blank line or the end of the file follows, keeps its place there too.
const opening = new RegExp(
  [
    String.raw`^(?:\xef\xbb\xbf)?`,
    String.raw`(?:@charset "[^"]*";(?:[ \t]*\r?\n)?)?`,
    String.raw`(?:\s*${comment}[ \t]*(?:\r?\n[ \t]*\r?\n|\s*$))*`,
  ].join(""),
);

// How a file ends its lines.
export function lineEndOf(source: string): string {
  return source.includes("\r\n") ? "\r\n" : "\n";
}

// The offset after what opens the file, before which nothing can be added.
export function openingEnd(source: string): number {
  return opening.exec(source)![0].length;
}

// The stylesheet with another value for a declaration.
export function withValue(sheet: Stylesheet, { valueStart, valueEnd }: Declaration, value: string): Stylesheet {
  return replaced(sheet, valueStart, valueEnd, value);
}

// The stylesheet without a declaration, or without its line when it is alone
// there.
export function withoutDeclaration(sheet: Stylesheet, { start, end }: Declaration): Stylesheet {
  const source = sourceOf(sheet);
  const [indent] = /[ \t]*$/.exec(source.slice(0, start))!;
  const startsLine = source[start - indent.length - 1] === "\n";
  if (!startsLine) return replaced(sheet, start - indent.length, end, "");
  const [space, lineEnd] = /^[ \t]*(\r?\n)?/.exec(source.slice(end))!;
  return replaced(sheet, lineEnd === undefined ? start : start - indent.length, end + space.length, "");
}

// The stylesheet with one more declaration in a rule, written as those beside
// it are: after the last one named `after`, or else after them all.
export function withDeclaration(sheet: Stylesheet, rule: Rule, added: NewDeclaration, after?: string): Stylesheet {
  const source = sourceOf(sheet);
  const lineEnd = lineEndOf(source);
  const own = sheet.declarations.filter((declaration) => declaration.rule === rule);
  const previous = own.findLast(({ name }) => name === after) ?? own.at(-1);
  if (!previous) {
    const body = source.slice(rule.bodyStart, rule.bodyEnd);
    const indent = lineIndent(source, rule.start) + indentOf(sheet);
    if (body.includes("\n")) return replaced(sheet, rule.bodyStart, rule.bodyStart, `${lineEnd}${indent}${textOf(added)};`);
    return replaced(sheet, rule.bodyStart, rule.bodyStart, ` ${textOf(added)};${body === "" ? " " : ""}`);
  }

  const { start, end, name, valueStart } = previous;
  const isClosed = source[end - 1] === ";";
  const colon = source.slice(start + Buffer.byteLength(name), valueStart) === ":" ? ":" : ": ";
  // The last one of a rule can do without its semicolon, and so can the new one
  // in its place.
  const text = textOf(added, colon) + (isClosed ? ";" : "");
  const closed = isClosed ? sheet : replaced(sheet, end, end, ";");
  const at = isClosed ? end : end + 1;
  if (!source.slice(rule.bodyStart, start).includes("\n")) {
    const [space] = /[ \t]*$/.exec(source.slice(0, start))!;
    return replaced(closed, at, at, space + text);
  }
  const place = at + (new RegExp(`^${restOfLine}`).exec(source.slice(end))?.[0].length ?? 0);
  return replaced(closed, place, place, lineEnd + lineIndent(source, start) + text);
}

// The stylesheet with a new rule for a mode, which holds one declaration. One
// for light mode goes before every other rule, and one for dark mode after the
// last rule for light mode among `lightRules`, whose values it has to follow.
// It is for the page as a whole, or for `selector`.
export function withRule(
  sheet: Stylesheet,
  mode: Mode,
  added: NewDeclaration,
  lightRules: Rule[],
  selector = selectorFor[mode],
): Stylesheet {
  const source = sourceOf(sheet);
  const lineEnd = lineEndOf(source);
  const isNested = (rule: Rule) => sheet.rules.some(({ start, end }) => start < rule.start && rule.end <= end);
  const light = mode === "dark" ? lightRules.findLast((rule) => !isNested(rule)) : undefined;
  const from = light?.end ?? sheet.headEnd;
  const line = from === 0 ? 0 : (new RegExp(`^${restOfLine}`).exec(source.slice(from))?.[0].length ?? 0);
  const at = light ? from + line : Math.max(from + line, openingEnd(source));

  const before = source.slice(0, at);
  const after = source.slice(at);
  const isOpen = !light && from > 0 && source[from - 1] !== ";";
  const isFirst = /^(?:\xef\xbb\xbf)?$/.test(before);
  const lead = isFirst || /\n[ \t]*\r?\n$/.test(before) ? "" : lineEnd.repeat(before.endsWith("\n") ? 1 : 2);
  const [, followingLine, blankLine] = /^[ \t]*(\r?\n)?([ \t]*(?:\r?\n|$))?/.exec(after)!;
  const isLast = after.trim() === "";
  const trail = lineEnd.repeat(isLast ? (after.includes("\n") ? 0 : 1) : followingLine ? (blankLine !== undefined ? 0 : 1) : 2);
  const rule = [`${selector} {`, `${indentOf(sheet)}${textOf(added)};`, "}"].join(lineEnd);
  return replaced(sheet, at, at, (isOpen ? ";" : "") + lead + rule + trail);
}

function textOf({ name, value, important }: NewDeclaration, colon = ": "): string {
  return `${name}${colon}${value}${important ? " !important" : ""}`;
}

// The indentation of a declaration in the file, the least one there is, or two
// spaces.
function indentOf(sheet: Stylesheet): string {
  const source = sourceOf(sheet);
  const indents = sheet.declarations.map(({ start }) => lineIndent(source, start)).filter((indent) => indent !== "");
  return indents.toSorted((a, b) => a.length - b.length)[0] ?? "  ";
}

// The white space which starts the line of an offset.
function lineIndent(source: string, offset: number): string {
  return /^[ \t]*/.exec(source.slice(source.lastIndexOf("\n", offset - 1) + 1, offset))![0];
}

// The bytes of a stylesheet, each as one character, so that an offset in one is
// that in the other.
function sourceOf({ bytes }: Stylesheet): string {
  return bytes.toString("latin1");
}

function replaced({ file, bytes }: Stylesheet, start: number, end: number, text: string): Stylesheet {
  return parseStylesheet(file, Buffer.concat([bytes.subarray(0, start), Buffer.from(text), bytes.subarray(end)]));
}
