// `draft <directory>`: writes a new Theme from the values chosen for a brand.

import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { exitCodes, parseCommandLine, UsageError } from "../lib/command.ts";
import { draftTheme } from "../lib/draft.ts";

export const usage = `Usage: theme-tuner.ts draft [options] <directory>
`;

export async function run(args: string[]): Promise<number> {
  const { values, positionals } = parseCommandLine({
    args,
    allowPositionals: true,
    options: { "brand-color": { type: "string" } },
  });
  if (positionals.length !== 1) throw new UsageError("give the directory to write one Theme to");
  const [directory] = positionals;
  const files = draftTheme({ brandColor: values["brand-color"]! });
  await mkdir(directory, { recursive: true });
  for (const [name, content] of files) await writeFile(join(directory, name), content);
  return exitCodes.success;
}
