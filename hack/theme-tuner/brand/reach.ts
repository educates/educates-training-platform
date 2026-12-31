// How the brand extraction reaches the web: only the hosts it is given,
// with a time and a size limit on each request.

// The most a request may take, and the most bytes it may read.
const requestTimeout = 15_000;
const bodyLimit = 8 * 1024 * 1024;
const redirectLimit = 5;

// How it names itself to the sites it reads.
const userAgent = "Mozilla/5.0 (compatible; educates-theme-tuner)";

export interface Fetched {
  // The address the response came from, after any redirects.
  url: string;
  status: number;
  contentType: string;
  body: Buffer;
}

// A request for an address on a host that wasn't given.
export class SkippedHost extends Error {
  constructor(host: string) {
    super(`host ${host} not given`);
  }
}

// Reads addresses on the hosts it allows.
export class Reach {
  private readonly hosts: Set<string>;

  constructor(hosts: string[]) {
    this.hosts = new Set(hosts.map((host) => host.toLowerCase()));
  }

  // Allows `url`'s host, with its port.
  allow(url: URL): void {
    this.hosts.add(url.host);
  }

  // Whether `url` is on an allowed host: one given with its port, or by its
  // name alone, which allows every port.
  allows(url: URL): boolean {
    return this.hosts.has(url.host) || this.hosts.has(url.hostname);
  }

  // Gets `address`, following redirects: anywhere for the page itself, and
  // only on allowed hosts for anything else, which throws SkippedHost.
  async get(address: string, { page = false } = {}): Promise<Fetched> {
    let url = new URL(address);
    for (let hop = 0; ; hop += 1) {
      if (!page && !this.allows(url)) throw new SkippedHost(url.host);
      const response = await fetch(url, {
        redirect: "manual",
        signal: AbortSignal.timeout(requestTimeout),
        headers: { "User-Agent": userAgent, Accept: page ? "text/html,application/xhtml+xml,*/*;q=0.8" : "*/*" },
      });
      const location = response.headers.get("location");
      if (response.status >= 300 && response.status < 400 && location) {
        await response.body?.cancel();
        if (hop >= redirectLimit) throw new Error(`more than ${redirectLimit} redirects`);
        url = new URL(location, url);
        continue;
      }
      return {
        url: url.href,
        status: response.status,
        contentType: response.headers.get("content-type") ?? "",
        body: await readLimited(response),
      };
    }
  }
}

async function readLimited(response: Response): Promise<Buffer> {
  const chunks: Uint8Array[] = [];
  let length = 0;
  if (response.body) {
    for await (const chunk of response.body) {
      chunks.push(chunk);
      length += chunk.length;
      if (length > bodyLimit) throw new Error(`a body of more than ${bodyLimit / 1024 / 1024} MiB`);
    }
  }
  return Buffer.concat(chunks);
}

// Whether `fetched` answered with success.
export function succeeded(fetched: Fetched): boolean {
  return fetched.status >= 200 && fetched.status <= 299;
}

// What became of a request, as the JSON reports it: the status its address
// answered with, the host it skipped, which wasn't given, or why it failed.
export interface FetchOutcome {
  status?: number;
  skipped?: string;
  error?: string;
}

// What became of an address the page or one of its stylesheets links.
export interface FetchReport extends FetchOutcome {
  url: string;
}

// The outcome of a request that threw `error`: skipped, or failed.
export function outcomeOfError(error: unknown): FetchOutcome {
  return error instanceof SkippedHost ? { skipped: error.message } : { error: failure(error) };
}

// The reason a request failed, in a phrase.
export function failure(error: unknown): string {
  if (error instanceof Error && error.cause instanceof Error) return `${error.message}: ${error.cause.message}`;
  return error instanceof Error ? error.message : String(error);
}
