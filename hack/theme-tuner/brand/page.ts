// What a page's markup says of it: its base address, the links and meta
// elements of its head, and which selectors find its header, its root and
// its buttons.

import type { Compound } from "./css.ts";
import { attribute, classesOf, elementsNamed, type MarkupElement } from "./html.ts";

// The address the page's relative addresses resolve against: its base
// element's, or its own.
export function baseUrl(document: MarkupElement, pageUrl: string): string {
  const href = elementsNamed(document, "base")
    .map((base) => attribute(base, "href"))
    .find((value) => value !== undefined);
  return href !== undefined && URL.canParse(href, pageUrl) ? new URL(href, pageUrl).href : pageUrl;
}

// `href` resolved against `base`, or undefined when it isn't an http or
// https address.
export function resolve(href: string | undefined, base: string): string | undefined {
  if (href === undefined || href.trim() === "" || !URL.canParse(href.trim(), base)) return undefined;
  const url = new URL(href.trim(), base);
  return url.protocol === "http:" || url.protocol === "https:" ? url.href : undefined;
}

// Whether `link`'s rel lists `rel`.
export function hasRel(link: MarkupElement, rel: string): boolean {
  return (attribute(link, "rel") ?? "").toLowerCase().split(/\s+/).includes(rel);
}

// The link elements whose rel lists `rel`, in document order.
export function linksWithRel(document: MarkupElement, rel: string): MarkupElement[] {
  return elementsNamed(document, "link").filter((link) => hasRel(link, rel));
}

// The meta elements whose name or property is `key`, in any case.
export function metaNamed(document: MarkupElement, key: string): MarkupElement[] {
  return elementsNamed(document, "meta").filter(
    (meta) => (attribute(meta, "name") ?? attribute(meta, "property") ?? "").toLowerCase() === key.toLowerCase(),
  );
}

// The class names and ids that make an element a page's header: header,
// navbar, masthead, topbar, nav, navigation or banner, alone or after site-,
// page-, global-, main- or top-.
const headerName = /^(site-|page-|global-|main-|top-)?(header|navbar|masthead|topbar|top-bar|nav|navigation|banner)$/i;

// Whether a compound selector, or an element read as one, selects a header:
// a header or nav element, the banner or navigation landmark, or a class or
// id that names a header.
export function selectsHeader(compound: Compound): boolean {
  if (compound.type === "header" || compound.type === "nav") return true;
  const roles = /^\s*role\s*=\s*["']?(banner|navigation)["']?\s*$/i;
  if (compound.attributes.some((text) => roles.test(text))) return true;
  return [...compound.classes, ...compound.ids].some((name) => headerName.test(name));
}

// Whether a compound selector selects the page's root, whose styles the whole
// page inherits: html, body or :root.
export function selectsRoot(compound: Compound): boolean {
  return compound.type === "html" || compound.type === "body" || compound.pseudoClasses.includes("root");
}

const buttonName = /(^|[-_])(btn|button|cta)([-_]|$)/i;

// Whether a compound selector selects a button: a button element, an input
// that submits or acts as one, or a class named a button.
export function selectsButton(subject: Compound): boolean {
  const submits = subject.attributes.some((text) => /^\s*type\s*=\s*["']?(submit|button)["']?\s*$/i.test(text));
  return (
    subject.type === "button" ||
    (subject.type === "input" && submits) ||
    subject.classes.some((name) => buttonName.test(name))
  );
}

// `node` as the compound selector that names it most closely: its tag, its
// classes, its id and its role.
export function compoundOf(node: MarkupElement): Compound {
  const id = attribute(node, "id");
  const role = attribute(node, "role");
  return {
    type: node.name,
    classes: classesOf(node),
    ids: id ? [id] : [],
    attributes: role ? [`role="${role}"`] : [],
    pseudoClasses: [],
    pseudoElement: false,
  };
}

// `node` as a short selector, such as header.site-header, for the JSON to
// say where it found something.
export function describe(node: MarkupElement): string {
  const id = attribute(node, "id");
  return `${node.name}${id ? `#${id}` : ""}${classesOf(node)
    .map((name) => `.${name}`)
    .join("")}`;
}
