// The server of the tuner: its addresses, and what answers each.

import { readFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Mode } from "../lib/color-modes.ts";
import { themeFile, themeFiles } from "../lib/theme.ts";
import { bundle } from "./bundles.ts";
import { readCatalogue } from "./catalogue.ts";
import { defaultsCatalogue, readDefaults } from "./defaults.ts";
import { contentTypeOf, readFileBelow, readThemeFile } from "./files.ts";
import { foreignRequestRefusal } from "./foreign-requests.ts";
import { frameScript, previewedPage } from "./previewed-page.ts";
import type { Preview, Sources } from "./previews.ts";
import { Refused } from "./refused.ts";
import { defaultsEditor } from "./saving/defaults-edits.ts";
import { changesIn, idIn, readBody } from "./saving/request.ts";
import { Saves } from "./saving/saves.ts";
import { themeEdits } from "./saving/theme-edits.ts";

// What answers a request.
export interface Answer {
  // Its content type.
  type: string;
  body: string | Buffer;
  // Its status, 200 when it is left out.
  status?: number;
}

export interface TunerServer {
  // Where it is, such as "http://127.0.0.1:8766".
  address: string;
  close(): Promise<void>;
}

const own = (path: string) => fileURLToPath(new URL(path, import.meta.url));

// The files of the tuner's own page, and its scripts, by their addresses.
const pageFiles: Record<string, string> = {
  "/": own("page/index.html"),
  "/tuner/tuner.css": own("page/tuner.css"),
};
const pageScripts: Record<string, string> = {
  "/tuner/tuner.js": own("page/main.ts"),
  [frameScript]: own("previews/frame.ts"),
};

// Starts the server on the loopback address, at `port`, or at a free one for 0,
// with the previews which are open.
export async function startServer(port: number, sources: Sources): Promise<TunerServer> {
  const { previews } = sources;
  const scripts = await bundle(
    sources.checkout,
    Object.assign({}, pageScripts, ...previews.map((preview) => preview.scripts)),
  );

  const isDefaults = sources.opened === "defaults";
  const catalogue = async () =>
    isDefaults ? defaultsCatalogue(await readDefaults(sources.checkout)) : readCatalogue(sources);
  const saves = new Saves(isDefaults ? await defaultsEditor(sources) : (changes) => themeEdits(sources, changes));

  // What answers a request for data, or to save, by its method and path.
  const routes: Record<string, (request: IncomingMessage) => Promise<Answer>> = {
    "GET /api/tokens": async () => inJson(await catalogue()),
    "GET /api/previews": async () => inJson({ previews: await Promise.all(previews.map(described)) }),
    "POST /api/diff": async (request) => inJson(await saves.show(changesIn(await readBody(request)))),
    "POST /api/save": async (request) => inJson(await saves.confirm(idIn(await readBody(request)))),
  };

  // What a request to read is answered with, the first which has its path.
  const readers = [ownFile, previewPage, themeFileAt, checkoutFile];

  const server = createServer(async (request, response) => {
    send(response, await answerTo(request).catch(answerToError));
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject).listen(port, "127.0.0.1", resolve);
  });
  const address = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { address, close };

  async function answerTo(request: IncomingMessage): Promise<Answer> {
    const refusal = foreignRequestRefusal(request.headers, address);
    if (refusal !== undefined) return inPlainText(403, refusal);
    const method = request.method === "HEAD" ? "GET" : request.method;
    const path = pathOf(address + request.url);
    if (path === undefined) return inPlainText(404, `There is no ${request.url} here`);
    const route = routes[`${method} ${path}`];
    if (route) return route(request);
    if (method !== "GET") return inPlainText(405, `${method} isn't a method of ${path}`);
    for (const read of readers) {
      const answer = await read(path);
      if (answer) return answer;
    }
    return inPlainText(404, `There is no ${path} here`);
  }

  async function ownFile(path: string): Promise<Answer | undefined> {
    const body = scripts.get(path);
    if (body) return { type: contentTypeOf(path), body };
    const file = Object.hasOwn(pageFiles, path) ? pageFiles[path] : undefined;
    return file === undefined ? undefined : { type: contentTypeOf(file), body: await readFile(file) };
  }

  // What the tuner's page needs to know of a preview.
  async function described({ name, page, views, parts }: Preview) {
    return { name, page, views, parts: await parts(sources) };
  }

  // A page of a preview, at /preview/<mode>/<name>/<path>, or a file beside it.
  async function previewPage(path: string): Promise<Answer | undefined> {
    const [, mode, name, rest] = /^\/preview\/(light|dark)\/([^/]+)\/(.*)$/.exec(path) ?? [];
    const preview = previews.find((preview) => preview.name === name);
    const answer = await preview?.serve(decodeURIComponent(rest), mode as Mode, sources);
    if (!answer?.type.startsWith("text/html")) return answer;
    return { ...answer, body: previewedPage(answer.body.toString(), preview!, mode as Mode) };
  }

  // A file of the Theme, where a workshop session or the training portal
  // serves it. The Secret of the default Theme has every file which a page asks
  // for, and those its directory leaves out are empty.
  async function themeFileAt(path: string): Promise<Answer | undefined> {
    const name = themeFile(path);
    if (name === undefined) return undefined;
    const isEmpty = isDefaults && themeFiles.includes(name);
    const body = (await readThemeFile(sources.theme, name)) ?? (isEmpty ? "" : undefined);
    return body === undefined ? undefined : { type: contentTypeOf(name), body };
  }

  // A file of the product's which a preview loads, where the product serves it.
  async function checkoutFile(path: string): Promise<Answer | undefined> {
    for (const [address, directory] of previews.flatMap(({ files }) => Object.entries(files))) {
      if (!path.startsWith(address)) continue;
      const body = await readFileBelow(join(sources.checkout, directory), decodeURIComponent(path.slice(address.length)));
      if (body) return { type: contentTypeOf(path), body };
    }
    return undefined;
  }

  async function close(): Promise<void> {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

// The path of an address, with its escapes, or undefined when it can't be read.
function pathOf(address: string): string | undefined {
  try {
    const { pathname } = new URL(address);
    decodeURIComponent(pathname);
    return pathname;
  } catch {
    return undefined;
  }
}

function answerToError(error: unknown): Answer {
  if (error instanceof Refused) return inPlainText(error.status, error.message);
  return inPlainText(500, error instanceof Error ? String(error.stack) : String(error));
}

function inJson(value: unknown): Answer {
  return { type: contentTypeOf("value.json"), body: JSON.stringify(value) };
}

function inPlainText(status: number, text: string): Answer {
  return { status, type: "text/plain; charset=utf-8", body: `${text}\n` };
}

// The browser keeps nothing it is sent, so that a file changed on disk shows
// the next time the browser asks for it.
function send(response: ServerResponse, { status = 200, type, body }: Answer): void {
  response.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" }).end(body);
}
