// The web app manifest a page links, for the colours it gives.

import { attribute, type MarkupElement } from "./html.ts";
import { linksWithRel, resolve } from "./page.ts";
import { succeeded, type Reach } from "./reach.ts";

export interface Manifest {
  url: string;
  themeColor?: string;
  backgroundColor?: string;
}

// The manifest `document` links, when it can be read.
export async function readManifest(
  document: MarkupElement,
  base: string,
  reach: Reach,
): Promise<Manifest | undefined> {
  const link = linksWithRel(document, "manifest")[0];
  const url = link && resolve(attribute(link, "href"), base);
  if (!url) return undefined;
  try {
    const fetched = await reach.get(url);
    if (!succeeded(fetched)) return undefined;
    const manifest: unknown = JSON.parse(fetched.body.toString("utf8"));
    if (typeof manifest !== "object" || manifest === null) return undefined;
    const color = (key: string): string | undefined => {
      const value = (manifest as Record<string, unknown>)[key];
      return typeof value === "string" ? value : undefined;
    };
    return { url: fetched.url, themeColor: color("theme_color"), backgroundColor: color("background_color") };
  } catch {
    return undefined;
  }
}
