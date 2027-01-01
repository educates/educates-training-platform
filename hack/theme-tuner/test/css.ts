// Reads a stylesheet into its parts for the tests, so that what a save makes of
// one is judged without the tool's own reader. It goes character by character as
// CSS Syntax Module Level 3 (https://www.w3.org/TR/css-syntax-3/) describes.

export interface Part {
  // An at-rule without a block is a statement. A rule opens and closes, and has
  // its parts between the two.
  kind: "comment" | "statement" | "open" | "declaration" | "close";
  // As it is written, without the semicolon or the white space around it. A
  // comment after a declaration which has no semicolon is a part of its own.
  text: string;
  // What the rules around it are opened with, outermost first.
  within: string[];
  // Of a declaration: its name, and its value with no comment or !important.
  name: string;
  value: string;
  important: boolean;
  // Whether a browser ignores it, since a value can't be written like this.
  ignored: boolean;
}

const space = /[ \t\r\n\f]/;
const closers: Record<string, string> = { "(": ")", "[": "]", "{": "}" };

export function partsOf(css: string): Part[] {
  const parts: Part[] = [];
  let at = css.startsWith("\ufeff") ? 1 : 0;
  readBlock([]);
  return parts;

  // Reads up to the brace which closes the block, or the end of the file.
  function readBlock(within: string[]): void {
    while (at < css.length) {
      const isNested = within.length > 0;
      if (space.test(css[at]) || (isNested && css[at] === ";")) at += 1;
      else if (css.startsWith("/*", at)) add("comment", within, at, (at = pieceEnd(css, at)));
      else if (isNested && css[at] === "}") return;
      else readPart(within, isNested);
    }
  }

  function readPart(within: string[], isNested: boolean): void {
    const start = at;
    const name = /^(?:[-\w]|[^\x00-\x7f]|\\[^])+/.exec(css.slice(start, start + 200))?.[0] ?? "";
    const isDeclaration = isNested && css[blankEnd(css, start + name.length)] === ":";
    const isAtRule = css[start] === "@";
    // Only the value of a custom property can hold a block.
    const stops = isDeclaration && name.startsWith("--") ? ";}" : isNested ? ";{}" : isAtRule ? ";{" : "{";
    at = stopFrom(css, start, stops);
    if (css[at] !== "{") {
      if (isDeclaration) addDeclaration(within, start, at, name);
      else add("statement", within, start, at);
      if (css[at] === ";") at += 1;
      return;
    }
    const opening = css.slice(start, at).trim();
    add("open", within, start, at);
    at += 1;
    readBlock([...within, opening]);
    add("close", within, at, at + 1);
    at += 1;
  }

  function addDeclaration(within: string[], start: number, end: number, name: string): void {
    const from = blankEnd(css, start + name.length) + 1;
    const written = plain(css.slice(from, end));
    // It is part of the value inside a bracket, such as one which isn't closed.
    const mark = stopFrom(written, 0, "!");
    const important = /^! ?important$/i.test(written.slice(mark));
    let last = from;
    for (let at = from; at < end; at = pieceEnd(css, at)) if (blankEnd(css, at) === at) last = pieceEnd(css, at);
    if (css[end] === ";") last = end;
    const value = (important ? written.slice(0, mark) : written).trim();
    const isBroken = stopFrom(value, 0, "!)]}") < value.length || /var\((?! ?--[^ ,)])/i.test(value);
    add("declaration", within, start, last, { name, value, important, ignored: name.startsWith("--") && isBroken });
    for (let at = last; at < end; at = pieceEnd(css, at)) {
      if (css.startsWith("/*", at)) add("comment", within, at, pieceEnd(css, at));
    }
  }

  function add(kind: Part["kind"], within: string[], start: number, end: number, declared: Partial<Part> = {}): void {
    parts.push({ kind, text: css.slice(start, end).trim(), within, name: "", value: "", important: false, ignored: false, ...declared });
  }
}

// A text without its comments, and with one space for any white space.
export function plain(css: string): string {
  let made = "";
  for (let at = 0; at < css.length; ) {
    const end = pieceEnd(css, at);
    if (!css.startsWith("/*", at)) made += space.test(css[at]) ? " " : css.slice(at, end);
    at = end;
  }
  return made.replace(/ +/g, " ").trim();
}

// The selectors of a rule, as plain text. With a stray brace before them, they
// are none together, as one alone would be.
export function selectorsOf(opening: string): string[] {
  if (stopFrom(opening, 0, "}") < opening.length) return [plain(opening)];
  const selectors: string[] = [];
  for (let at = 0; at <= opening.length; at += 1) {
    const end = stopFrom(opening, at, ",");
    selectors.push(plain(opening.slice(at, end)));
    at = end;
  }
  return selectors;
}

// The offset of the first of `stops` which is outside any brackets, strings and
// comments, or the end of the text.
function stopFrom(css: string, at: number, stops: string): number {
  const open: string[] = [];
  while (at < css.length) {
    if (open.length === 0 && stops.includes(css[at])) return at;
    if (css[at] === open.at(-1)) open.pop();
    else if (css[at] in closers) open.push(closers[css[at]]);
    at = pieceEnd(css, at);
  }
  return at;
}

function blankEnd(css: string, at: number): number {
  while (at < css.length && (space.test(css[at]) || css.startsWith("/*", at))) at = pieceEnd(css, at);
  return at;
}

// The offset after the comment, string, address, escape or character at `at`.
function pieceEnd(css: string, at: number): number {
  if (css.startsWith("/*", at)) return (css.indexOf("*/", at + 2) + 1 || css.length) + 1;
  if (css[at] === "\\") return escapeEnd(css, at);
  if (css[at] === '"' || css[at] === "'") {
    let end = at + 1;
    // A line break ends a string which isn't closed.
    while (end < css.length && css[end] !== css[at] && !/[\r\n\f]/.test(css[end])) {
      end = css[end] === "\\" ? escapeEnd(css, end) : end + 1;
    }
    return css[end] === css[at] ? end + 1 : end;
  }
  const address = /^url\([ \t\r\n\f]*(?=[^"' \t\r\n\f])/i.exec(css.slice(at, at + 40));
  if (!address || /[-\w\\]/.test(css[at - 1] ?? "")) return at + 1;
  let end = at + address[0].length;
  while (end < css.length && css[end] !== ")") end = css[end] === "\\" ? escapeEnd(css, end) : end + 1;
  return end + 1;
}

// A line break of two characters is one.
function escapeEnd(css: string, at: number): number {
  return at + (css.startsWith("\r\n", at + 1) ? 3 : 2);
}
