// Reads a website's page as served, with the stylesheets and the web app
// manifest it links, and gives the candidates for a brand it finds there. It
// finds them, and leaves the choice to whoever reads them.
//
// It reaches only the page's own host, the one the page's redirects end on,
// and the hosts it is given, such as the site's CDN. What the page links on
// another host it lists as skipped, unread.

import { colorsOf, type Color, type ColorRole } from "./color-candidates.ts";
import { fontsOf, type Font } from "./font-candidates.ts";
import { attribute, collapse, elementsNamed, parseHtml, type MarkupElement } from "./html.ts";
import { readManifest } from "./manifest.ts";
import { baseUrl } from "./page.ts";
import { radiiOf, type Radius } from "./radius-candidates.ts";
import { failure, Reach, succeeded, type Fetched, type FetchReport } from "./reach.ts";
import { stylesOf } from "./styles.ts";
import { readStylesheets } from "./stylesheets.ts";

export interface Brand {
  // The address asked for.
  url: string;
  page: {
    // The address the page came from, after any redirects.
    url: string;
    // The status it answered with, when it answered.
    status?: number;
    // How many characters of text it shows, when it could be read.
    textLength?: number;
  };
  // Why the brand can't be judged from the page as served, or null when it
  // can.
  refusal: Refusal | null;
  colors: Color[];
  fonts: Font[];
  radii: Radius[];
  // What became of the web app manifest, null when the page links none, and of
  // each stylesheet the page links or a stylesheet imports.
  manifest: FetchReport | null;
  stylesheets: FetchReport[];
}

// "refused" when the page couldn't be read as HTML, and "thin" when it holds
// too little to judge, though what was found is still given.
export interface Refusal {
  kind: "refused" | "thin";
  reason: string;
}

// The fewest characters of text a page shows, as its server renders it, for
// the brand to be judged by it. A page rendered by a script in the web browser
// holds next to none.
const minimumTextLength = 200;

// The roles of the colours a brand colour or a header colour comes from.
const judgingColorRoles: ColorRole[] = ["theme-color", "custom-property", "button", "link", "header"];

// Reads the brand of the page at `address`, an http or https address,
// reaching the `hosts` given besides the page's own, each a name, for every
// port, or a name and a port.
export async function extractBrand(address: string, hosts: string[]): Promise<Brand> {
  const reach = new Reach(hosts);
  reach.allow(new URL(address));
  const refused = (page: Brand["page"], reason: string): Brand => ({
    url: address,
    page,
    refusal: { kind: "refused", reason },
    colors: [],
    fonts: [],
    radii: [],
    manifest: null,
    stylesheets: [],
  });
  let fetched: Fetched;
  try {
    fetched = await reach.get(address, { page: true });
  } catch (error) {
    return refused({ url: address }, failure(error));
  }
  const { url, status, contentType } = fetched;
  if (!succeeded(fetched)) return refused({ url, status }, `the page answered HTTP ${status}`);
  if (!/^(text\/html|application\/xhtml\+xml)\b/i.test(contentType)) {
    return refused({ url, status }, `the page is ${contentType || "of no content type"}, not HTML`);
  }

  reach.allow(new URL(url));
  const document = parseHtml(fetched.body.toString("utf8"));
  const base = baseUrl(document, url);
  const [{ manifest, report }, { sheets, reports }] = await Promise.all([
    readManifest(document, base, reach),
    readStylesheets(document, base, url, reach),
  ]);
  const styles = stylesOf(document, url, sheets);
  const colors = colorsOf(document, manifest, styles);
  const textLength = visibleTextLength(document);
  return {
    url: address,
    page: { url, status, textLength },
    refusal: thinness(textLength, colors),
    colors,
    fonts: fontsOf(sheets, reports, styles),
    radii: radiiOf(styles),
    manifest: report,
    stylesheets: reports,
  };
}

// Whether a page of this much text and these colours is too thin to judge a
// brand by, and why.
function thinness(textLength: number, colors: Color[]): Refusal | null {
  const reasons: string[] = [];
  if (textLength < minimumTextLength) {
    reasons.push(`the page holds ${textLength} characters of text, too few to judge: a browser may render the rest`);
  }
  if (!colors.some(({ role }) => judgingColorRoles.includes(role))) {
    reasons.push("its styles give no colour to a theme, a custom property, a button, a link or a header");
  }
  return reasons.length === 0 ? null : { kind: "thin", reason: reasons.join("; ") };
}

// How many characters of text the page's body shows, its runs of whitespace
// counted as one, leaving out scripts, styles, what it shows only without
// scripts, its SVG drawings' text, and templates other than the declarative
// shadow roots a server renders web components into.
function visibleTextLength(document: MarkupElement): number {
  const shown = (node: MarkupElement): string =>
    node.children
      .map((child) => {
        if (child.kind === "text") return child.value;
        if (["script", "style", "noscript", "svg", "head", "title"].includes(child.name)) return "";
        if (child.name === "template" && attribute(child, "shadowrootmode") === undefined) return "";
        return shown(child);
      })
      .join("");
  return collapse(shown(elementsNamed(document, "body")[0] ?? document)).length;
}
