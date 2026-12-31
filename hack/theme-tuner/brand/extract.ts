// Reads a website's page as served, with the stylesheets and the web app
// manifest it links, and gives the candidates for a brand it finds there.
//
// It reaches only the page's own host, the one the page's redirects end on,
// and the hosts it is given, such as the site's CDN. Any stylesheet on another
// host it lists as skipped, unread.

import { colorsOf, type Color } from "./color-candidates.ts";
import { fontsOf, type Font } from "./font-candidates.ts";
import { parseHtml } from "./html.ts";
import { readManifest } from "./manifest.ts";
import { baseUrl } from "./page.ts";
import { radiiOf, type Radius } from "./radius-candidates.ts";
import { Reach } from "./reach.ts";
import { stylesOf } from "./styles.ts";
import { readStylesheets, type SheetReport } from "./stylesheets.ts";

export interface Brand {
  // The address asked for.
  url: string;
  // The address the page came from, after any redirects, and its status.
  page: { url: string; status: number };
  refusal: null;
  colors: Color[];
  fonts: Font[];
  radii: Radius[];
  // What became of each stylesheet the page links or a stylesheet imports.
  stylesheets: SheetReport[];
}

// Reads the brand of the page at `address`, an http or https address,
// reaching the `hosts` given besides the page's own.
export async function extractBrand(address: string, hosts: string[]): Promise<Brand> {
  const reach = new Reach(hosts);
  reach.allow(new URL(address));
  const page = await reach.get(address, { page: true });
  reach.allow(new URL(page.url));
  const document = parseHtml(page.body.toString("utf8"));
  const base = baseUrl(document, page.url);
  const [manifest, { sheets, reports }] = await Promise.all([
    readManifest(document, base, reach),
    readStylesheets(document, base, page.url, reach),
  ]);
  const styles = stylesOf(document, page.url, sheets);
  return {
    url: address,
    page: { url: page.url, status: page.status },
    refusal: null,
    colors: colorsOf(document, manifest, styles),
    fonts: fontsOf(sheets, reports, styles),
    radii: radiiOf(styles),
    stylesheets: reports,
  };
}
