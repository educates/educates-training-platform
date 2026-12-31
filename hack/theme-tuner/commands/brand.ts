// `brand <address>`: reads a website's page for its brand, and prints the
// candidates it finds as JSON.

import { extractBrand } from "../brand/extract.ts";
import { exitCodes, parseCommandLine } from "../lib/command.ts";

export const usage = `Usage: theme-tuner.ts brand <address>

Reads the page of a website at <address> for its brand, and prints as JSON the
candidate colours it finds, each with where it was found.

Exit status: 0 when it prints the JSON, 2 when the command line is misused.
`;

export async function run(args: string[]): Promise<number> {
  const { positionals } = parseCommandLine({ args, allowPositionals: true, options: {} });
  process.stdout.write(`${JSON.stringify(await extractBrand(positionals[0], []), null, 2)}\n`);
  return exitCodes.success;
}
