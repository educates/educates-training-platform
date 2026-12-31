// `draft <directory>`: writes a new Theme from the values chosen for a brand.

import { access, mkdir, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { readBrandFile, readBrandValue, type BrandValues } from "../lib/brand-values.ts";
import { defaultDashboardTheme, ownCheckout, requireCheckout } from "../lib/checkout.ts";
import { exitCodes, parseCommandLine, UsageError } from "../lib/command.ts";
import { draftTheme } from "../lib/draft.ts";
import { readEducatesLook } from "../lib/educates-look.ts";

export const usage = `Usage: theme-tuner.ts draft [options] <directory>
`;

// The option which gives each value.
const optionOf = {
  brandColor: "brand-color",
  headerColor: "header-color",
  font: "font",
  headingFont: "heading-font",
  cardRadius: "card-radius",
  controlRadius: "control-radius",
} as const satisfies Record<keyof BrandValues, string>;

export async function run(args: string[]): Promise<number> {
  const { values, positionals } = parseCommandLine({
    args,
    allowPositionals: true,
    options: {
      "brand-color": { type: "string" },
      "header-color": { type: "string" },
      font: { type: "string" },
      "heading-font": { type: "string" },
      "card-radius": { type: "string" },
      "control-radius": { type: "string" },
      from: { type: "string" },
      checkout: { type: "string", default: ownCheckout },
    },
  });
  if (positionals.length !== 1) throw new UsageError("give the directory to write one Theme to");
  const [directory] = positionals;
  const chosen = values.from === undefined ? {} : await readFrom(values.from);
  const { brandColor, ...others } = { ...chosen, ...brandOptions(values) };
  if (brandColor === undefined) {
    throw new UsageError("give the colour of the brand, with --brand-color or as brandColor in the file --from names");
  }
  await refuseInUse(directory);
  await requireCheckout(values.checkout, defaultDashboardTheme);
  const { files } = draftTheme({ brandColor, ...others }, await readEducatesLook(values.checkout));
  await mkdir(directory, { recursive: true });
  for (const [name, content] of files) {
    await writeFile(join(directory, name), content, { flag: "wx" });
  }
  return exitCodes.success;
}

async function readFrom(file: string): Promise<Partial<BrandValues>> {
  await access(file).catch(() => {
    throw new UsageError(`there is no file ${file}`);
  });
  return readBrandFile(file);
}

// The values which the options give, by their keys.
function brandOptions(values: Record<string, unknown>): Partial<BrandValues> {
  const given: Partial<BrandValues> = {};
  for (const [key, option] of Object.entries(optionOf) as [keyof BrandValues, string][]) {
    if (values[option] === undefined) continue;
    try {
      given[key] = readBrandValue(key, values[option], `--${option}`);
    } catch (error) {
      throw new UsageError((error as Error).message);
    }
  }
  return given;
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
