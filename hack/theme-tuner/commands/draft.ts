// `draft <directory>`: writes a new Theme from the values chosen for a brand.

import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { ownCheckout } from "../lib/checkout.ts";
import { exitCodes, parseCommandLine, UsageError } from "../lib/command.ts";
import { draftTheme } from "../lib/draft.ts";

export const usage = `Usage: theme-tuner.ts draft [options] <directory>
`;

export async function run(args: string[]): Promise<number> {
  const { values, positionals } = parseCommandLine({
    args,
    allowPositionals: true,
    options: { "brand-color": { type: "string" }, "header-color": { type: "string" } },
  });
  if (positionals.length !== 1) throw new UsageError("give the directory to write one Theme to");
  const [directory] = positionals;
  const files = await draftTheme(
    { brandColor: values["brand-color"]!, headerColor: values["header-color"] },
    ownCheckout,
  );
  await mkdir(directory, { recursive: true });
  for (const [name, content] of files) await writeFile(join(directory, name), content);
  return exitCodes.success;
}
