// A page's styles: the stylesheets it links and the ones they import, its
// style elements and its style attributes, read in the order a browser
// applies them, and its custom properties, through which a value's var()
// resolves.

import { parseStylesheet, splitSelectorList, subjectOf, type Declaration, type Rule, type StyleRule } from "./css.ts";
import { attribute, descendants, type MarkupElement } from "./html.ts";
import { hasRel, resolve } from "./page.ts";
import { outcomeOfError, succeeded, type FetchReport, type Reach } from "./reach.ts";

// How deep @import rules are followed.
const importDepth = 3;

export interface Sheet {
  // The stylesheet's address, or the page's for a style element.
  url: string;
  rules: Rule[];
}

// The page's stylesheets, its linked ones read on the hosts `reach` allows,
// and a report of each it links or imports.
export async function readStylesheets(
  document: MarkupElement,
  base: string,
  pageUrl: string,
  reach: Reach,
): Promise<{ sheets: Sheet[]; reports: FetchReport[] }> {
  const reports: FetchReport[] = [];
  const seen = new Set<string>();

  // A sheet, the sheets its imports name before it.
  const load = async (url: string, depth: number): Promise<Sheet[]> => {
    if (seen.has(url)) return [];
    seen.add(url);
    const report: FetchReport = { url };
    reports.push(report);
    try {
      const fetched = await reach.get(url);
      report.status = fetched.status;
      if (!succeeded(fetched)) return [];
      return withImports({ url: fetched.url, rules: parseStylesheet(fetched.body.toString("utf8")) }, depth);
    } catch (error) {
      Object.assign(report, outcomeOfError(error));
      return [];
    }
  };

  const withImports = async (sheet: Sheet, depth: number): Promise<Sheet[]> => {
    if (depth >= importDepth) return [sheet];
    const imports = sheet.rules.flatMap((rule) => (rule.kind === "import" ? [resolve(rule.url, sheet.url)] : []));
    const imported = await Promise.all(imports.filter((url) => url !== undefined).map((url) => load(url, depth + 1)));
    return [...imported.flat(), sheet];
  };

  const pending: Promise<Sheet[]>[] = [];
  for (const node of descendants(document)) {
    if (node.name === "style") {
      pending.push(withImports({ url: pageUrl, rules: parseStylesheet(textContent(node)) }, 0));
    } else if (node.name === "link" && isStylesheetLink(node)) {
      const url = resolve(attribute(node, "href"), base);
      if (url) pending.push(load(url, 0));
    }
  }
  return { sheets: (await Promise.all(pending)).flat(), reports };
}

function textContent(node: MarkupElement): string {
  return node.children.map((child) => (child.kind === "text" ? child.value : "")).join("");
}

// Whether `link` loads a stylesheet: one whose rel says so, which isn't an
// alternative one, or a preload of one.
function isStylesheetLink(link: MarkupElement): boolean {
  if (hasRel(link, "stylesheet")) return !hasRel(link, "alternate");
  return hasRel(link, "preload") && (attribute(link, "as") ?? "").toLowerCase() === "style";
}

// The declarations of a style attribute.
export function styleAttributeDeclarations(style: string): Declaration[] {
  const [rule] = parseStylesheet(`x{${style}}`);
  return rule?.kind === "style" ? rule.declarations : [];
}

// Whether a rule with these media conditions applies to a screen in the
// light scheme: none of them asks for the dark scheme or for print.
export function appliesToLightScreen(media: string[]): boolean {
  return !media.some(
    (condition) => /prefers-color-scheme\s*:\s*dark/i.test(condition) || /^\s*print\b/i.test(condition),
  );
}

// Whether a selector applies only in a page's dark mode, as a class or a
// data attribute that names it does.
export function selectsDarkMode(selector: string): boolean {
  return (
    /\.(dark|dark-mode|dark-theme|theme-dark)(?![\w-])/i.test(selector) ||
    /\[data-[\w-]*(theme|mode|scheme)[\w-]*\s*=\s*["']?dark["']?\s*\]/i.test(selector)
  );
}

// The custom properties a declaration's value uses through var(), in order.
export function customPropertiesUsedIn(value: string): string[] {
  return [...value.matchAll(/var\(\s*(--[\w-]+)/g)].map((match) => match[1]);
}

// The page's custom properties: the value each resolves var() with in the light
// scheme, and how often the styles use each.
export class CustomProperties {
  private readonly values = new Map<string, string>();
  private readonly uses = new Map<string, number>();

  // Takes each custom property's value from `rules`, leaving out those of a dark
  // mode: a root's, the last one there, or else the first that any rule gives.
  constructor(rules: StyleRule[], extraValues: string[]) {
    const rootValues = new Map<string, string>();
    for (const rule of rules) {
      const selectors = splitSelectorList(rule.selector).filter((selector) => !selectsDarkMode(selector));
      const atRoot = selectors.some((selector) => {
        const subject = subjectOf(selector);
        return (
          ["html", "body", "*"].includes(subject.type) ||
          subject.pseudoClasses.some((name) => name === "root" || name === "host")
        );
      });
      for (const { property, value } of rule.declarations) {
        if (property.startsWith("--") && selectors.length > 0) {
          if (atRoot) rootValues.set(property, value);
          else if (!this.values.has(property)) this.values.set(property, value);
        }
        this.count(value);
      }
    }
    for (const [property, value] of rootValues) this.values.set(property, value);
    extraValues.forEach((value) => this.count(value));
  }

  private count(value: string): void {
    for (const property of customPropertiesUsedIn(value)) this.uses.set(property, (this.uses.get(property) ?? 0) + 1);
  }

  // How often the styles use `property` through var().
  usesOf(property: string): number {
    return this.uses.get(property) ?? 0;
  }

  // `value` as the light scheme computes it: each var() replaced by its
  // custom property's value, or by its fallback where the page sets no such
  // property, and each light-dark() by its first, light, value.
  resolve(value: string, depth = 0): string {
    if (depth > 10) return value;
    const resolved = replaceCalls(value, "var", ([name, ...fallback]) =>
      this.resolve((this.values.get(name.trim()) ?? fallback.join(",")).trim(), depth + 1),
    );
    return replaceCalls(resolved, "light-dark", ([light]) => this.resolve(light.trim(), depth + 1));
  }
}

// `value` with each call of the function `name` replaced by what `replace`
// makes of its arguments, split at their top-level commas.
function replaceCalls(value: string, name: string, replace: (args: string[]) => string): string {
  let out = "";
  let at = 0;
  for (;;) {
    const start = value.indexOf(`${name}(`, at);
    if (start === -1 || /[\w-]/.test(value[start - 1] ?? "")) {
      if (start === -1) return out + value.slice(at);
      out += value.slice(at, start + name.length);
      at = start + name.length;
      continue;
    }
    const end = closingParenthesis(value, start + name.length);
    out += value.slice(at, start) + replace(splitArguments(value.slice(start + name.length + 1, end)));
    at = end + 1;
  }
}

// A function's arguments, split at their top-level commas.
function splitArguments(args: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let at = 0; at < args.length; at += 1) {
    if (args[at] === "(") depth += 1;
    else if (args[at] === ")") depth -= 1;
    else if (args[at] === "," && depth === 0) {
      parts.push(args.slice(start, at));
      start = at + 1;
    }
  }
  return [...parts, args.slice(start)];
}

// The position of the ")" that closes the "(" at `open`.
function closingParenthesis(text: string, open: number): number {
  let depth = 0;
  for (let at = open; at < text.length; at += 1) {
    if (text[at] === "(") depth += 1;
    else if (text[at] === ")" && --depth === 0) return at;
  }
  return text.length;
}
