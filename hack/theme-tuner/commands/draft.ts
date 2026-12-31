// `draft <directory>`: writes a new Theme from the values chosen for a brand.

import { mkdir, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { defaultDashboardTheme, ownCheckout, requireCheckout } from "../lib/checkout.ts";
import { exitCodes, parseCommandLine, UsageError } from "../lib/command.ts";
import { draftTheme } from "../lib/draft.ts";

export const usage = `Usage: theme-tuner.ts draft [options] <directory>
`;

export async function run(args: string[]): Promise<number> {
  const { values, positionals } = parseCommandLine({
    args,
    allowPositionals: true,
    options: { "brand-color": { type: "string" }, "header-color": { type: "string" },
      checkout: { type: "string", default: ownCheckout } },
  });
  if (positionals.length !== 1) throw new UsageError("give the directory to write one Theme to");
  const [directory] = positionals;
  await refuseInUse(directory);
  await requireCheckout(values.checkout, defaultDashboardTheme);
  const files = await draftTheme(
    { brandColor: values["brand-color"]!, headerColor: values["header-color"] },
    values.checkout,
  );
  await mkdir(directory, { recursive: true });
  for (const [name, content] of files) {
    await writeFile(join(directory, name), content, { flag: "wx" });
  }
  return exitCodes.success;
}

// Refuses a directory with anything in it, hidden files included, since all of
// it would become part of the Theme's Secret.
async function refuseInUse(directory: string): Promise<void> {
  const held = await readdir(directory).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return [];
    if (error.code === "ENOTDIR") throw new UsageError(`${directory} is not a directory`);
    throw error;
  });
  if (held.length === 0) return;
  throw new Error(`${directory} already holds ${held.sort()[0]}, so nothing was written: give a new or empty directory`);
}
