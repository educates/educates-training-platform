// `font <family> <directory>`: makes a Theme serve an openly licensed font
// itself.

import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { downloadFont, findOpenFont, fontFilesOf, fontWeightOf, googleFonts } from "../brand/font.ts";
import { exitCodes, parseCommandLine, UsageError } from "../lib/command.ts";
import { servedWeights, withFonts, type NewFont } from "../lib/theme-fonts.ts";
import { readTheme, requireThemeDirectory } from "../lib/theme.ts";

// The weights the pages of Educates use: text, headings, the titles of the
// instructions and bold text.
const pageWeights = ["400", "500", "600", "700"];

export const usage = `Usage: theme-tuner.ts font [options] <family> <directory>

Makes the Theme whose files are in <directory> serve the font family <family>
itself. It downloads the family's files, writes the rules which load them to
the Theme's fonts.css, and imports that in its three stylesheets. The font
tokens stay as they are.

The family has to be in the Google Fonts catalogue, which holds only openly
licensed ones. When it isn't, or a download fails, nothing is written.

Options:
  --weight <weight>   A weight to download, from 1 to 1000. Repeat it for more
                      than one. By default, those the pages of Educates use:
                      ${pageWeights.join(", ")}.
  --json              Print the result as JSON.
  --catalogue <url>   Where the catalogue is served. By default, from the
                      google/fonts repository on GitHub.
  --css2-api <url>    Where the Google Fonts CSS2 API is served. By default,
                      ${googleFonts.css2Api}.

Exit status: 0 when the Theme serves the font, 1 when the font isn't in the
catalogue or can't be added, 2 when the command line is misused.
`;

// The names of the licences the catalogue gives a code for.
const licenceNames: Record<string, string> = {
  OFL: "SIL Open Font License 1.1",
  APACHE2: "Apache License 2.0",
  UFL: "Ubuntu Font License 1.0",
};

export async function run(args: string[]): Promise<number> {
  const { values, positionals } = parseCommandLine({
    args,
    allowPositionals: true,
    options: {
      json: { type: "boolean", default: false },
      weight: { type: "string", multiple: true, default: pageWeights },
      catalogue: { type: "string", default: googleFonts.catalogue },
      "css2-api": { type: "string", default: googleFonts.css2Api },
    },
  });
  const [family, directory] = positionals;
  if (positionals.length !== 2 || family.trim() === "") {
    throw new UsageError("give the name of one font family and the directory of one Theme");
  }
  const asked = values.weight.map(Number);
  if (asked.some((weight) => !Number.isInteger(weight) || weight < 1 || weight > 1000)) {
    throw new UsageError("--weight takes a whole number from 1 to 1000, such as 400");
  }
  await requireThemeDirectory(directory);
  const theme = await readTheme(directory);

  const font = await findOpenFont(family, values.catalogue);
  if (!font) {
    const reason = `${family} isn't in the Google Fonts catalogue, so nothing says it is openly licensed`;
    if (!values.json) throw new Error(`${reason}. Nothing was written.`);
    printJson({ family, inCatalogue: false });
    return exitCodes.failure;
  }

  // A variable font is one file, so it has to go on covering the weights which
  // the Theme already serves.
  const served = servedWeights(theme, font.name);
  const weights = [...asked, ...served.flat()];
  const isServed = ([min, max]: [number, number]) => served.some(([from, to]) => from <= min && max <= to);
  const fonts: NewFont[] = [];
  for (const file of await fontFilesOf(font, weights, values["css2-api"])) {
    if (!isServed(file.weights)) fonts.push({ ...file, contents: await downloadFont(file) });
  }
  const changes = withFonts(theme, font.name, fonts);
  for (const [name, contents] of changes) await writeFile(join(directory, name), contents);

  const added: Added = {
    family: font.name,
    inCatalogue: true,
    licence: font.licence,
    fonts: fonts.map(({ name, weights, contents }) => ({
      file: name,
      weight: fontWeightOf(weights),
      bytes: contents.length,
    })),
    written: [...changes.keys()],
  };
  if (values.json) printJson(added);
  else process.stdout.write(asText(directory, added));
  return exitCodes.success;
}

// What --json prints for a family the catalogue holds.
interface Added {
  // The family and the code of its licence, as the catalogue has them.
  family: string;
  inCatalogue: true;
  licence: string;
  // The font files written, each with the weights it covers as `font-weight`
  // gives them, and then every file written.
  fonts: { file: string; weight: string; bytes: number }[];
  written: string[];
}

function printJson(result: object): void {
  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
}

function asText(directory: string, { family, licence, fonts, written }: Added): string {
  const lines = written.map((name) => {
    const weight = fonts.find(({ file }) => file === name)?.weight.replace(" ", " to ");
    return `Wrote ${join(directory, name)}${weight === undefined ? "" : `, weight ${weight}`}`;
  });
  if (lines.length === 0) lines.push("The Theme already serves it, so nothing was written.");
  return `${family} is openly licensed, under the ${licenceNames[licence] ?? licence}.\n${lines.join("\n")}\n`;
}
