// The server of the tuner: its addresses, and what answers each.

import { readFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { fileURLToPath } from "node:url";
import { refusalOf } from "./refusals.ts";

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

const pageFile = (name: string) => fileURLToPath(new URL(`page/${name}`, import.meta.url));

// Starts the server on the loopback address, at `port`, or at a free one for 0.
export async function startServer(port: number): Promise<TunerServer> {
  // What answers each address, by its method and path.
  const routes: Record<string, () => Promise<Answer>> = {
    "GET /": async () => ({ type: "text/html; charset=utf-8", body: await readFile(pageFile("index.html")) }),
  };

  const server = createServer(async (request, response) => send(response, await answerTo(request)));
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject).listen(port, "127.0.0.1", resolve);
  });
  const address = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { address, close };

  async function answerTo(request: IncomingMessage): Promise<Answer> {
    const refusal = refusalOf(request.headers, address);
    if (refusal !== undefined) return inPlainText(403, refusal);
    const method = request.method === "HEAD" ? "GET" : request.method;
    const { pathname } = new URL(request.url ?? "/", address);
    const route = routes[`${method} ${pathname}`];
    if (route) return route();
    if (method !== "GET") return inPlainText(405, `${method} isn't a method of ${pathname}`);
    return inPlainText(404, `There is no ${pathname} here`);
  }

  async function close(): Promise<void> {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

function inPlainText(status: number, text: string): Answer {
  return { status, type: "text/plain; charset=utf-8", body: `${text}\n` };
}

// The browser keeps nothing it is sent, so that a file changed on disk shows
// the next time the browser asks for it.
function send(response: ServerResponse, { status = 200, type, body }: Answer): void {
  response.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" }).end(body);
}
