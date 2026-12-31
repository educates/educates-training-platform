// The web app manifest a page links, for the colours it gives.

import { attribute, type MarkupElement } from "./html.ts";
import { linksWithRel, resolve } from "./page.ts";
import { outcomeOfError, succeeded, type FetchReport, type Reach } from "./reach.ts";

export interface Manifest {
  url: string;
  themeColor?: string;
  backgroundColor?: string;
}

// The manifest `document` links, when it can be read on the hosts `reach`
// allows, and a report of it, when the page links one.
export async function readManifest(
  document: MarkupElement,
  base: string,
  reach: Reach,
): Promise<{ manifest?: Manifest; report: FetchReport | null }> {
  const link = linksWithRel(document, "manifest")[0];
  const url = link && resolve(attribute(link, "href"), base);
  if (!url) return { report: null };
  const report: FetchReport = { url };
  try {
    const fetched = await reach.get(url);
    report.status = fetched.status;
    if (!succeeded(fetched)) return { report };
    const members: unknown = JSON.parse(fetched.body.toString("utf8"));
    const color = (name: string): string | undefined => {
      const value = (members as Record<string, unknown> | null)?.[name];
      return typeof value === "string" ? value : undefined;
    };
    const manifest = { url: fetched.url, themeColor: color("theme_color"), backgroundColor: color("background_color") };
    return { manifest, report };
  } catch (error) {
    return { report: Object.assign(report, outcomeOfError(error)) };
  }
}
