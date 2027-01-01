// `draft <directory>`: writes a new Theme from the values chosen for a brand.

import { access, mkdir, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { readBrandFile, readBrandValue, type BrandValues } from "../lib/brand-values.ts";
import { defaultThemeStylesheets, ownCheckout, requireCheckout } from "../lib/checkout.ts";
import { modes } from "../lib/color-modes.ts";
import { exitCodes, parseCommandLine, UsageError } from "../lib/command.ts";
import { draftTheme, type Draft } from "../lib/draft.ts";
import { readEducatesLook, type EducatesLook } from "../lib/educates-look.ts";

export const usage = `Usage: theme-tuner.ts draft [options] <directory>

Writes a new Theme for a brand into <directory>, which has to be new or empty.
The Theme offers light and dark modes. Its accent, its links and its header have
the colours given, moved in lightness where text wouldn't read well, and its
terminals have those of Educates' default Theme. The result says which moved.

Options:
  --brand-color <color>     The colour of the brand, for the accent. It is the
                            only value a draft needs.
  --header-color <color>    The colour of the bars at the top of the pages. By
                            default, they follow the accent.
  --font <family>           The font family of the text.
  --heading-font <family>   The font family of the headings. By default, that of
                            the text.
  --card-radius <length>    The corners of cards.
  --control-radius <length> The corners of buttons and other controls.
  --from <file>             A JSON file with some of these values, which can
                            have comments. Its keys are brandColor, headerColor,
                            font, headingFont, cardRadius and controlRadius. An
                            option wins over the file.
  --json                    Print the result as JSON.
  --checkout <dir>          The Educates checkout to read Educates' own colours
                            and its default Theme from. By default, the one this
                            tool is in.

Exit status: 0 when the Theme is written, 1 when the directory holds files or
the file has a mistake, 2 when the command line is misused.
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
      json: { type: "boolean", default: false },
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
  await requireCheckout(values.checkout, defaultThemeStylesheets.dashboard);
  const brand = { brandColor, ...others };
  const look = await readEducatesLook(values.checkout);
  const { tokens, files } = draftTheme(brand, look);
  await mkdir(directory, { recursive: true });
  for (const [name, content] of files) {
    await writeFile(join(directory, name), content, { flag: "wx" });
  }
  process.stdout.write(
    values.json
      ? `${JSON.stringify({ tokens, written: [...files.keys()] }, null, 2)}\n`
      : asText(directory, brand, tokens, look.colors),
  );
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

// Says what became of each colour given, and which of Educates' own had to move.
function asText(
  directory: string,
  { brandColor, headerColor }: BrandValues,
  tokens: Draft["tokens"],
  educates: EducatesLook["colors"],
): string {
  const lines = [`Wrote a Theme with light and dark modes to ${directory}.\n`];
  const report = (label: string, given: string, token: string) => {
    for (const mode of modes) {
      lines.push(`${label} in ${mode} mode: ${outcome(given, tokens[mode][token])}\n`);
    }
  };
  report("Accent", brandColor, "--educates-color-accent");
  report("Links", brandColor, "--educates-color-accent-strong");
  if (headerColor !== undefined) report("Header", headerColor, "--educates-color-header");
  for (const mode of modes) {
    // A mode where Educates' own reads well can have it written out.
    const noteInk = tokens[mode]["--educates-admonition-note-ink"];
    if (noteInk === undefined || noteInk === educates[mode].noteInk) continue;
    lines.push(`Text of notes in ${mode} mode: ${noteInk}, moved from Educates' own so that it reads well\n`);
  }
  return lines.join("");
}

function outcome(given: string, used: string): string {
  if (used === given) return `${used}, as given`;
  if (used.startsWith("#")) return `${used}, moved from ${given} so that it reads well`;
  return `Educates' own, since ${given} needs dark text`;
}
