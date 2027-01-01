// Reads a stylesheet into its rules, declarations and imports, each with the
// file, the line and the bytes it stands at, so that a mistake can be named
// by its place and a declaration changed without touching a byte around it.
//
// It follows CSS Syntax Module Level 3 (https://www.w3.org/TR/css-syntax-3/)
// and CSS Nesting (https://www.w3.org/TR/css-nesting-1/) for what is a rule
// and what a declaration, and so takes a slip such as a missing semicolon or
// a stray brace as a browser does.

import { readFile } from "node:fs/promises";

// Where something stands in a file.
export interface Location {
  // The file's name, as given to the reader.
  file: string;
  // The line it starts on, from 1.
  line: number;
  // The offset of its first byte in the file, and the offset after its last.
  start: number;
  end: number;
}

// A block of declarations.
export interface Rule extends Location {
  // The selectors of a style rule, each with its comments left out, its white
  // space collapsed and the selector it is nested in made part of it. Empty
  // for an at-rule which holds declarations of its own, such as @font-face.
  selectors: string[];
  // The at-rules around the declarations, outermost first, each with its
  // conditions, such as "@media print" or "@font-face".
  atRules: string[];
  // The offsets of what stands between its braces.
  bodyStart: number;
  bodyEnd: number;
}

// What a rule is for, with the at-rules around it.
export function whereOf({ atRules, selectors }: Rule): string {
  return [...atRules, selectors.join(", ")].filter(Boolean).join(" ");
}

export interface Declaration extends Location {
  // In lower case, except a custom property's name, which keeps its case. Its
  // `end` is after its semicolon, or where it has none, after its last word.
  name: string;
  // The value, with its comments and !important left out and its white space
  // collapsed.
  value: string;
  important: boolean;
  // Whether the browser ignores it, since it is a custom property and its value
  // can't be read, such as one which ends in a misspelt !important.
  ignored: boolean;
  // The offsets of the value as it is written, without !important.
  valueStart: number;
  valueEnd: number;
  // The custom properties the value reads with var(), and the addresses it
  // refers to with url(), src() or image-set().
  reads: Reference[];
  urls: Reference[];
  // The rule it is in.
  rule: Rule;
}

export interface Reference extends Location {
  // The custom property's name, or the address.
  name: string;
}

export interface Import extends Location {
  url: string;
  // The layer and the media or feature conditions it applies under, or "".
  conditions: string;
  // Whether the browser ignores it, since it follows another rule or is
  // inside one.
  ignored: boolean;
}

export interface Stylesheet {
  file: string;
  bytes: Buffer;
  // In the order they are written.
  rules: Rule[];
  declarations: Declaration[];
  imports: Import[];
  // The offset after the last statement which every rule has to follow, such as
  // an @import or the @charset, or 0 when there is none.
  headEnd: number;
}

export async function readStylesheet(path: string, file: string = path): Promise<Stylesheet> {
  return parseStylesheet(file, await readFile(path));
}

// The pieces a stylesheet is made of, as far as telling its rules and
// declarations apart needs. An unquoted url() is one piece, since what is in
// it isn't CSS, and so is a string.
const pieceKinds = ["comment", "space", "string", "url", "word", "mark"] as const;
type PieceKind = (typeof pieceKinds)[number];

interface Piece {
  kind: PieceKind;
  start: number;
  end: number;
  text: string;
}

const pieces = new RegExp(
  [
    String.raw`(?<comment>/\*[^]*?(?:\*/|$))`,
    // A byte order mark at the start of the file is read as space.
    String.raw`(?<space>^\xef\xbb\xbf|[ \t\r\n\f]+)`,
    // A line break ends a string, unless a backslash is before it, and CRLF is
    // one line break.
    String.raw`(?<string>"[^"\\\n\r\f]*(?:\\(?:\r\n|[^])[^"\\\n\r\f]*)*"?|'[^'\\\n\r\f]*(?:\\(?:\r\n|[^])[^'\\\n\r\f]*)*'?)`,
    String.raw`(?<url>url\([ \t\r\n\f]*(?!["' \t\r\n\f])[^\\)]*(?:\\[^][^\\)]*)*\)?)`,
    String.raw`(?<word>(?:[-\w\x80-\xff]|\\[^\n\r\f])+)`,
    String.raw`(?<mark>[^])`,
  ].join("|"),
  "gi",
);

const closers: Record<string, string> = { "(": ")", "[": "]", "{": "}" };

// A string which ends.
const wholeString = /^(["'])(?:\\[^]|[^\\])*\1$/;

// The rules around what is being read.
interface Context {
  selectors: string[];
  atRules: string[];
}

// Reads the stylesheet `bytes` hold. Each byte is read as one character, so
// that a character's offset is its byte's, whatever encoding or invalid bytes
// the file has. CSS's own marks are all ASCII, and text is decoded as UTF-8
// when it is taken out.
export function parseStylesheet(file: string, bytes: Buffer): Stylesheet {
  const source = bytes.toString("latin1");
  const all = piecesOf(source);
  const lineStarts = [0, ...[...source.matchAll(/\n/g)].map((match) => match.index + 1)];
  const sheet: Stylesheet = { file, bytes, rules: [], declarations: [], imports: [], headEnd: 0 };
  // Whether a rule which an @import can't follow has been read, and whether one
  // with a block has.
  let importsClosed = false;
  let headClosed = false;
  let at = 0;

  readContents({ selectors: [], atRules: [] }, undefined);
  return sheet;

  // Reads rules, and in a block declarations too, up to the block's closing
  // brace or the end of the file. `block` gives the rule its own declarations
  // are in.
  function readContents(context: Context, block: (() => Rule) | undefined): void {
    while (at < all.length) {
      const piece = all[at];
      if (isBlank(piece) || (block && piece.text === ";")) at += 1;
      else if (block && piece.text === "}") return;
      else if (piece.text === "@" && all[at + 1]?.kind === "word") readAtRule(context, block !== undefined);
      else if (!block || startsRule(at)) readStyleRule(context, block !== undefined);
      else readDeclaration(block());
    }
  }

  function readAtRule(context: Context, inBlock: boolean): void {
    const first = at;
    const name = all[at + 1].text.toLowerCase();
    at = findStop(at, inBlock ? ";{}" : ";{");
    const preludeEnd = at;
    if (all[at]?.text !== "{") {
      if (all[at]?.text === ";") at += 1;
      if (name === "import") readImport(first, preludeEnd, inBlock || importsClosed);
      else if (name !== "charset" && name !== "layer") importsClosed = true;
      if (!headClosed && /^(?:charset|import|layer|namespace)$/.test(name)) sheet.headEnd = all[at - 1].end;
      return;
    }
    importsClosed = true;
    readBlock(first, { ...context, atRules: [...context.atRules, textOf(first, preludeEnd)] });
  }

  function readStyleRule(context: Context, inBlock: boolean): void {
    const first = at;
    at = findStop(at, inBlock ? "{}" : "{");
    // Without a block, it is no rule at all.
    if (all[at]?.text !== "{") return;
    importsClosed = true;
    // A stray brace before its selectors makes the browser ignore the rule, as it
    // ignores one for a selector it doesn't know.
    const hasBrace = all.slice(first, at).some(({ text }) => text === "}");
    const selectors = hasBrace ? [textOf(first, at)] : selectorsOf(first, at);
    readBlock(first, { ...context, selectors: nestedSelectors(context.selectors, selectors) });
  }

  // Reads the block opening at `at`, of the rule whose first piece is `first`.
  // The rule is listed when it is a style rule, or once it is found to hold
  // declarations of its own.
  function readBlock(first: number, context: Context): void {
    const open = at;
    headClosed = true;
    const rule: Rule = { ...locate(first, first), ...context, bodyStart: all[open].end, bodyEnd: all[open].end };
    let listed = false;
    const list = () => {
      if (!listed) sheet.rules.push(rule);
      listed = true;
      return rule;
    };
    if (all[first].text !== "@") list();
    at += 1;
    readContents(context, list);
    rule.bodyEnd = all[at]?.start ?? source.length;
    rule.end = all[at]?.end ?? source.length;
    at += 1;
  }

  // Whether the pieces from `index`, inside a block, are a nested rule rather
  // than a declaration: they reach a brace before a semicolon, and aren't a
  // custom property, whose value can hold braces.
  function startsRule(index: number): boolean {
    return !isCustomProperty(index) && all[findStop(index, ";{}")]?.text === "{";
  }

  function isCustomProperty(index: number): boolean {
    return all[index].text.startsWith("--") && all[skipBlank(index + 1)]?.text === ":";
  }

  function readDeclaration(rule: Rule): void {
    const first = at;
    at = findStop(at, ";}");
    const stop = at;
    if (all[at]?.text === ";") at += 1;
    const colon = skipBlank(first + 1);
    if (all[first].kind !== "word" || all[colon]?.text !== ":" || colon >= stop) return;
    let valueTo = skipBlankBack(stop, colon + 1);
    const exclamation = skipBlankBack(valueTo - 1, colon + 1) - 1;
    // Inside a bracket, such as one which isn't closed, it is part of the value.
    const isMarked = findStop(colon + 1, "!", valueTo) === exclamation;
    const important = isMarked && all[valueTo - 1].text.toLowerCase() === "important";
    if (important) valueTo = skipBlankBack(exclamation, colon + 1);
    const valueFrom = Math.min(skipBlank(colon + 1), valueTo);
    const name = decode(all[first].text);
    sheet.declarations.push({
      ...locate(first, all[stop]?.text === ";" ? at : skipBlankBack(stop, colon + 1)),
      name: name.startsWith("--") ? name : name.toLowerCase(),
      value: textOf(valueFrom, valueTo),
      important,
      ignored: name.startsWith("--") && !isReadable(valueFrom, valueTo),
      valueStart: valueFrom < valueTo ? all[valueFrom].start : all[colon].end,
      valueEnd: valueFrom < valueTo ? all[valueTo - 1].end : all[colon].end,
      ...referencesIn(valueFrom, valueTo),
      rule,
    });
  }

  // Whether the pieces can be the value of a custom property: each string and
  // address is whole, each var() names a property, nothing is closed which isn't
  // open, and a `!` is inside brackets.
  function isReadable(from: number, to: number): boolean {
    const open: string[] = [];
    for (let index = from; index < to; index += 1) {
      const { kind, text, end } = all[index];
      if (kind === "string" && !wholeString.test(text) && end < source.length) return false;
      if (kind === "url" && needsQuotes(text)) return false;
      if (kind === "word" && text.toLowerCase() === "var" && all[index + 1]?.text === "(") {
        const named = skipBlank(index + 2);
        if (!/^--./.test(all[named]?.text ?? "") || !/^[,)]?$/.test(all[skipBlank(named + 1)]?.text ?? "")) return false;
      }
      if (kind !== "mark") continue;
      if (text in closers) open.push(closers[text]);
      else if (/[)\]}]/.test(text) && open.pop() !== text) return false;
      else if (text === "!" && open.length === 0) return false;
    }
    return true;
  }

  function readImport(first: number, end: number, ignored: boolean): void {
    const from = skipBlank(first + 2);
    const address = addressAt(from);
    if (address === undefined || from >= end) return;
    sheet.imports.push({
      ...locate(first, at),
      url: address.url,
      conditions: textOf(address.next, end),
      ignored,
    });
  }

  function referencesIn(from: number, to: number): Pick<Declaration, "reads" | "urls"> {
    const reads: Reference[] = [];
    const urls: Reference[] = [];
    const functions: string[] = [];
    for (let index = from; index < to; index += 1) {
      const { kind, text } = all[index];
      const before = all[index - 1];
      if (text === "(") functions.push(before.kind === "word" ? before.text.toLowerCase() : "");
      else if (text === ")") functions.pop();
      const inside = functions.at(-1) ?? "";
      const isFirst = all[skipBlankBack(index, from) - 1].text === "(";
      if (kind === "word" && text.startsWith("--") && inside === "var" && isFirst) {
        reads.push({ ...locate(index, index + 1), name: decode(text) });
      } else if (kind === "url" || (kind === "string" && /^(?:url|src|(?:-webkit-)?image-set)$/.test(inside))) {
        urls.push({ ...locate(index, index + 1), name: addressAt(index)!.url });
      }
    }
    return { reads, urls };
  }

  // The address at `index`, as a string, a url() of either form or a src(),
  // and the index after it.
  function addressAt(index: number): { url: string; next: number } | undefined {
    const piece = all[index];
    if (piece?.kind === "string" || piece?.kind === "url") {
      const around = piece.kind === "string" ? /^["']|["']$/g : /^url\([ \t\r\n\f]*|[ \t\r\n\f]*\)$/gi;
      return { url: withoutEscapes(decode(piece.text).replace(around, "")), next: index + 1 };
    }
    if (!/^(?:url|src)$/i.test(piece?.text ?? "") || all[index + 1]?.text !== "(") return undefined;
    const address = addressAt(skipBlank(index + 2));
    return address && { url: address.url, next: skipBlank(address.next) + 1 };
  }

  function selectorsOf(from: number, to: number): string[] {
    const selectors: string[] = [];
    for (let index = from; index < to; index += 1) {
      const comma = findStop(index, ",", to);
      selectors.push(textOf(index, comma));
      index = comma;
    }
    return selectors;
  }

  // The index of the first of `stops` from `index` which is outside any
  // brackets opened on the way, or `end` when there is none before it.
  function findStop(index: number, stops: string, end = all.length): number {
    const open: string[] = [];
    for (; index < end; index += 1) {
      const { kind, text } = all[index];
      if (kind !== "mark") continue;
      if (open.length === 0 && stops.includes(text)) return index;
      if (text === open.at(-1)) open.pop();
      else if (text in closers) open.push(closers[text]);
    }
    return index;
  }

  function skipBlank(index: number): number {
    while (index < all.length && isBlank(all[index])) index += 1;
    return index;
  }

  // The index after the last piece before `index` which isn't blank, or `from`
  // when each one is.
  function skipBlankBack(index: number, from: number): number {
    while (index > from && isBlank(all[index - 1])) index -= 1;
    return index;
  }

  function textOf(from: number, to: number): string {
    return decode(
      all
        .slice(from, to)
        .map(({ kind, text }) => (kind === "comment" ? "" : kind === "space" ? " " : text))
        .join(""),
    ).replace(/^ +| +$/g, "");
  }

  function locate(from: number, to: number): Location {
    const { start } = all[from];
    return { file, line: lineAt(lineStarts, start), start, end: to > from ? all[to - 1].end : start };
  }
}

// The value a custom property has when `text` is written as its value, or
// undefined for a text which doesn't stay one value there, such as one which
// ends the declaration or takes in what follows it.
export function valueOf(text: string): string | undefined {
  const { rules, declarations } = parseStylesheet("", Buffer.from(`:root{--value:${text};--next:1}`));
  const [written, next] = declarations;
  const isOne = rules.length === 1 && declarations.length === 2 && next.name === "--next" && !written.important;
  return isOne && written.value !== "" ? written.value : undefined;
}

function piecesOf(source: string): Piece[] {
  return [...source.matchAll(pieces)].map((match) => ({
    kind: pieceKinds.find((kind) => match.groups![kind] !== undefined)!,
    start: match.index,
    end: match.index + match[0].length,
    text: match[0],
  }));
}

function isBlank(piece: Piece): boolean {
  return piece.kind === "space" || piece.kind === "comment";
}

function decode(text: string): string {
  return Buffer.from(text, "latin1").toString("utf8");
}

// Whether an unquoted url() has something in it which only a string can have.
function needsQuotes(url: string): boolean {
  const address = url.replace(/^url\([ \t\r\n\f]*/i, "").replace(/\\(?:[\da-f]{1,6}[ \t\r\n\f]?|[^])/gi, "x");
  return /["'(]|[ \t\r\n\f]+[^) \t\r\n\f]/.test(address);
}

// A string's or an address's text without its escapes.
function withoutEscapes(text: string): string {
  return text.replace(/\\(?:([0-9a-f]{1,6})[ \t\r\n\f]?|\r\n|[\n\r\f]|([^]))/gi, (_, code?: string, character?: string) =>
    code === undefined ? (character ?? "") : String.fromCodePoint(Math.min(parseInt(code, 16), 0x10ffff)),
  );
}

// A nested rule's selectors, made whole: each with "&" standing for the one it
// is nested in, or following it as a descendant.
function nestedSelectors(parents: string[], selectors: string[]): string[] {
  if (parents.length === 0) return selectors;
  return parents.flatMap((parent) =>
    selectors.map((selector) => (selector.includes("&") ? selector.replaceAll("&", parent) : `${parent} ${selector}`)),
  );
}

// The line, from 1, of the character at `offset`.
function lineAt(lineStarts: number[], offset: number): number {
  let low = 0;
  let high = lineStarts.length;
  while (high - low > 1) {
    const middle = (low + high) >> 1;
    if (lineStarts[middle] <= offset) low = middle;
    else high = middle;
  }
  return low + 1;
}
