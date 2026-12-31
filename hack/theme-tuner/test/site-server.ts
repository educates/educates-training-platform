// Serves a saved site, one directory of fixtures/sites/, on the loopback
// address as a company's web server would: a path which ends in "/" is
// answered with that directory's index.html, and each file with the content
// type its extension names.

import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { extname, join, normalize } from "node:path";
import type { TestContext } from "node:test";
import { fileURLToPath } from "node:url";

const sites = fileURLToPath(new URL("fixtures/sites/", import.meta.url));

const contentTypes: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".webmanifest": "application/manifest+json",
};

export interface SavedSite {
  // The site's origin, by the address 127.0.0.1.
  origin: string;
  // The same server by the name localhost, which stands for another host of
  // the site, such as its CDN. The site's files name it "{{other-origin}}".
  otherOrigin: string;
  // The addresses the server has been asked for, in order.
  requests: string[];
  stop(): Promise<void>;
}

export interface SiteOptions {
  // The status that a path's file is answered with, 200 by default.
  statuses?: Record<string, number>;
  // The address that a path redirects to, "{{other-origin}}" included.
  redirects?: Record<string, string>;
}

// Serves the saved site named `name` until stop() is called or the test ends.
export async function serveSite(
  t: TestContext,
  name: string,
  { statuses = {}, redirects = {} }: SiteOptions = {},
): Promise<SavedSite> {
  const requests: string[] = [];
  const server = createServer(async (request, response) => {
    const { href, pathname } = new URL(request.url ?? "/", `http://${request.headers.host}`);
    requests.push(href);
    if (redirects[pathname] !== undefined) {
      response.writeHead(302, { Location: named(redirects[pathname]) }).end();
      return;
    }
    const file = join(sites, name, normalize(pathname.endsWith("/") ? `${pathname}index.html` : pathname));
    const text = await readFile(file, "utf8").catch(() => undefined);
    if (text === undefined) {
      response.writeHead(404, { "Content-Type": "text/plain" }).end("Not found");
      return;
    }
    response.writeHead(statuses[pathname] ?? 200, { "Content-Type": contentTypes[extname(file)] }).end(named(text));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  const otherOrigin = `http://localhost:${port}`;
  const named = (text: string) => text.replaceAll("{{other-origin}}", otherOrigin);
  const stop = async () => {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  };
  t.after(stop);
  return { origin: `http://127.0.0.1:${port}`, otherOrigin, requests, stop };
}
