// `brand <address>`: reads a website's page for its brand, and prints the
// candidates it finds as JSON.

import { extractBrand } from "../brand/extract.ts";
import { exitCodes, parseCommandLine, UsageError } from "../lib/command.ts";

export const usage = `Usage: theme-tuner.ts brand [options] <address>

Reads the page of a website at <address>, an http or https address, for its
brand. It prints as JSON the candidate colours, fonts and corner radii it
finds, each with how often and where it was found.

It reaches the page's own host, the one its redirects end on, and the hosts
given with --host. What the page links on another host is listed as skipped.

Options:
  --host <host>    A host to read the page's stylesheets and web app manifest
                   from as well, such as the site's CDN, with a port or for
                   every port. It can be given more than once.

Exit status: 0 when it prints the JSON, whose "refusal" says whether the page
could be read and judged, 2 when the command line is misused.
`;

export async function run(args: string[]): Promise<number> {
  const { values, positionals } = parseCommandLine({
    args,
    allowPositionals: true,
    options: { host: { type: "string", multiple: true, default: [] } },
  });
  const address = pageAddress(positionals);
  for (const host of values.host) {
    if (!/^[^\s/@?#]+$/.test(host)) throw new UsageError(`--host takes a host, such as cdn.example.com, not ${host}`);
  }
  process.stdout.write(`${JSON.stringify(await extractBrand(address, values.host), null, 2)}\n`);
  return exitCodes.success;
}

function pageAddress(positionals: string[]): string {
  if (positionals.length !== 1) throw new UsageError("give the address of one page");
  const [address] = positionals;
  if (!/^https?:\/\//i.test(address) || !URL.canParse(address)) {
    throw new UsageError(`${address} is not an http or https address`);
  }
  return address;
}
