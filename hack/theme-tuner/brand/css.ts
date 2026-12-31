// A forgiving CSS parser, enough to read a website's stylesheets for its
// brand. It follows the shape CSS Syntax Module Level 3 gives a stylesheet
// (https://www.w3.org/TR/css-syntax-3/): comments, strings, at-rules with a
// prelude and a block or a semicolon, and style rules of a selector list and
// a block of declarations, which may nest further style rules as CSS Nesting
// (https://www.w3.org/TR/css-nesting-1/) allows. It flattens the rules of
// @media, @supports, @layer, @container and @scope into the list, each with
// the media conditions around it, and skips every other at-rule's block.

export interface Declaration {
  // In lowercase, except a custom property's name, which keeps its case.
  property: string;
  value: string;
}

export interface StyleRule {
  kind: "style";
  selector: string;
  declarations: Declaration[];
  // The conditions of the @media rules around it, outermost first.
  media: string[];
}

export interface FontFaceRule {
  kind: "font-face";
  declarations: Declaration[];
  media: string[];
}

export interface ImportRule {
  kind: "import";
  url: string;
}

export type Rule = StyleRule | FontFaceRule | ImportRule;

// The at-rules whose blocks hold rules the stylesheet applies.
const groupingAtRules = new Set(["media", "supports", "layer", "container", "scope", "document", "-moz-document"]);

export function parseStylesheet(css: string): Rule[] {
  const text = stripComments(css);
  const rules: Rule[] = [];
  parseRules(text, 0, text.length, [], rules);
  return rules;
}

// `css` without its comments, keeping the strings that look like one.
function stripComments(css: string): string {
  let out = "";
  for (let at = 0; at < css.length;) {
    const character = css[at];
    if (character === '"' || character === "'") {
      const end = stringEnd(css, at);
      out += css.slice(at, end);
      at = end;
    } else if (css.startsWith("/*", at)) {
      const end = css.indexOf("*/", at + 2);
      at = end === -1 ? css.length : end + 2;
      out += " ";
    } else {
      out += character;
      at += 1;
    }
  }
  return out;
}

// Where the string that opens at `at` ends: after its closing quote, or at
// the end of its line, where an unclosed string ends.
function stringEnd(text: string, at: number): number {
  const quote = text[at];
  let position = at + 1;
  while (position < text.length && text[position] !== quote && text[position] !== "\n") {
    position += text[position] === "\\" ? 2 : 1;
  }
  return Math.min(text.length, position + 1);
}

// The position of the first of `stops` at the top level of `text` from
// `at`, outside strings, parentheses and brackets, or `end` when none is.
function findTopLevel(text: string, at: number, end: number, stops: string): number {
  let depth = 0;
  for (let position = at; position < end;) {
    const character = text[position];
    if (character === '"' || character === "'") {
      position = stringEnd(text, position);
      continue;
    }
    if (depth === 0 && stops.includes(character)) return position;
    if (character === "(" || character === "[") depth += 1;
    else if ((character === ")" || character === "]") && depth > 0) depth -= 1;
    position += 1;
  }
  return end;
}

// The position of the "}" that closes the block opened at `open`.
function blockEnd(text: string, open: number, end: number): number {
  let depth = 0;
  for (let position = open; position < end;) {
    const character = text[position];
    if (character === '"' || character === "'") {
      position = stringEnd(text, position);
      continue;
    }
    if (character === "{") depth += 1;
    else if (character === "}" && --depth === 0) return position;
    position += 1;
  }
  return end;
}

function parseRules(text: string, start: number, end: number, media: string[], rules: Rule[]): void {
  let at = start;
  while (at < end) {
    while (at < end && /[\s;]/.test(text[at])) at += 1;
    if (at >= end) break;
    const stop = findTopLevel(text, at, end, text[at] === "@" ? "{;" : "{");
    const prelude = text.slice(at, stop).trim();
    if (stop >= end || text[stop] === ";") {
      if (prelude.startsWith("@")) addImport(prelude, rules);
      at = stop + 1;
      continue;
    }
    const close = blockEnd(text, stop, end);
    if (prelude.startsWith("@")) {
      const name = /^@([\w-]+)/.exec(prelude)?.[1]?.toLowerCase() ?? "";
      const condition = prelude.slice(name.length + 1).trim();
      if (groupingAtRules.has(name)) {
        parseRules(text, stop + 1, close, name === "media" ? [...media, condition] : media, rules);
      } else if (name === "font-face") {
        rules.push({ kind: "font-face", declarations: parseBlock(text, stop + 1, close, "", media, rules), media });
      }
    } else {
      addStyleRule(text, stop + 1, close, prelude, media, rules);
    }
    at = close + 1;
  }
}

function addImport(prelude: string, rules: Rule[]): void {
  const match = /^@import\s+(?:url\(\s*(?:"([^"]*)"|'([^']*)'|([^)\s]*))\s*\)|"([^"]*)"|'([^']*)')/i.exec(prelude);
  const url = match?.slice(1).find((part) => part !== undefined);
  if (url) rules.push({ kind: "import", url });
}

// Adds the style rule whose block lies between `start` and `end` to `rules`,
// and then the rules it nests.
function addStyleRule(text: string, start: number, end: number, selector: string, media: string[], rules: Rule[]) {
  const rule: StyleRule = { kind: "style", selector, declarations: [], media };
  rules.push(rule);
  rule.declarations = parseBlock(text, start, end, selector, media, rules);
}

// The declarations of the block between `start` and `end`, adding the style
// rules it nests to `rules`, their selectors relative to `parent`.
function parseBlock(
  text: string,
  start: number,
  end: number,
  parent: string,
  media: string[],
  rules: Rule[],
): Declaration[] {
  const declarations: Declaration[] = [];
  let at = start;
  while (at < end) {
    const stop = findTopLevel(text, at, end, ";{");
    if (stop < end && text[stop] === "{") {
      const close = blockEnd(text, stop, end);
      const nested = text.slice(at, stop).trim();
      if (!nested.startsWith("@")) addStyleRule(text, stop + 1, close, nestedSelector(parent, nested), media, rules);
      at = close + 1;
      continue;
    }
    const declaration = text.slice(at, stop);
    const colon = declaration.indexOf(":");
    if (colon > 0) {
      const name = declaration.slice(0, colon).trim();
      const value = declaration
        .slice(colon + 1)
        .replace(/!\s*important\s*$/i, "")
        .trim();
      if (/^-?[\w-]+$/.test(name))
        declarations.push({ property: name.startsWith("--") ? name : name.toLowerCase(), value });
    }
    at = stop + 1;
  }
  return declarations;
}

// A nested rule's selector, made whole: each of its selectors with "&"
// standing for each of the parent's, or after the parent's as a descendant.
function nestedSelector(parent: string, nested: string): string {
  const parents = splitSelectorList(parent);
  return splitSelectorList(nested)
    .flatMap((selector) =>
      parents.map((outer) => (selector.includes("&") ? selector.replaceAll("&", outer) : `${outer} ${selector}`)),
    )
    .join(", ");
}

// The selectors of a selector list, split at its top-level commas.
export function splitSelectorList(selector: string): string[] {
  const selectors: string[] = [];
  let at = 0;
  for (;;) {
    const comma = findTopLevel(selector, at, selector.length, ",");
    const part = selector.slice(at, comma).trim();
    if (part) selectors.push(part);
    if (comma >= selector.length) return selectors;
    at = comma + 1;
  }
}

export interface Compound {
  // The type selector in lowercase, or "" when it has none.
  type: string;
  classes: string[];
  ids: string[];
  // Each attribute selector's text between its brackets.
  attributes: string[];
  // Each pseudo-class's name in lowercase, without its arguments.
  pseudoClasses: string[];
  pseudoElement: boolean;
}

// The compound selector a complex selector's rule applies to: the last one,
// after its last combinator.
export function subjectOf(selector: string): Compound {
  let start = 0;
  for (let at = 0; at < selector.length;) {
    const next = findTopLevel(selector, at, selector.length, " >+~");
    if (next >= selector.length) break;
    start = next + 1;
    at = next + 1;
  }
  return parseCompound(selector.slice(start).trim());
}

function parseCompound(compound: string): Compound {
  const parsed: Compound = { type: "", classes: [], ids: [], attributes: [], pseudoClasses: [], pseudoElement: false };
  const type = /^(\*|[a-zA-Z][\w-]*)/.exec(compound);
  if (type) parsed.type = type[1].toLowerCase();
  // The arguments of pseudo-classes such as :not() select other elements.
  let bare = compound;
  while (/\([^()]*\)/.test(bare)) bare = bare.replace(/\([^()]*\)/g, "");
  for (const match of bare.matchAll(/(::?|\.|#)(-?[\w-]+)|\[([^\]]*)\]/g)) {
    if (match[3] !== undefined) parsed.attributes.push(match[3]);
    else if (match[1] === ".") parsed.classes.push(match[2]);
    else if (match[1] === "#") parsed.ids.push(match[2]);
    else if (
      match[1] === "::" ||
      /^(before|after|first-line|first-letter|placeholder|marker|selection)$/i.test(match[2])
    ) {
      parsed.pseudoElement = true;
    } else parsed.pseudoClasses.push(match[2].toLowerCase());
  }
  return parsed;
}
