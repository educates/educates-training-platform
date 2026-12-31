// `brand <address>`: reads a website's page for its brand, and prints the
// candidates it finds as JSON.

import { extractBrand } from "../brand/extract.ts";
import { exitCodes, parseCommandLine } from "../lib/command.ts";

export const usage = `Usage: theme-tuner.ts brand [options] <address>

Reads the page of a website at <address> for its brand, and prints as JSON the
candidate colours it finds, each with where it was found.

It reaches the page's own host, the one its redirects end on, and the hosts
given with --host. What the page links on another host is listed as skipped.

Options:
  --host <host>    A host to read the page's stylesheets and web app manifest
                   from as well, such as the site's CDN, with a port or for
                   every port. It can be given more than once.

Exit status: 0 when it prints the JSON, 2 when the command line is misused.
`;

export async function run(args: string[]): Promise<number> {
  const { values, positionals } = parseCommandLine({
    args,
    allowPositionals: true,
    options: { host: { type: "string", multiple: true, default: [] } },
  });
  process.stdout.write(`${JSON.stringify(await extractBrand(positionals[0], values.host), null, 2)}\n`);
  return exitCodes.success;
}
