// `check <directory>`: says whether a Theme is sound, and names the file and
// line of each mistake which breaks it. It also warns about text which is hard
// to read on its background.

import { stat } from "node:fs/promises";
import { join } from "node:path";
import { ownCheckout, requireCheckout } from "../lib/checkout.ts";
import { exitCodes, parseCommandLine, UsageError } from "../lib/command.ts";
import { mistakesIn, type Mistake } from "../lib/mistakes.ts";
import { readPageStyles } from "../lib/page-styles.ts";
import { readTheme } from "../lib/theme.ts";
import { readTokens } from "../lib/tokens.ts";
import { warningsIn, type Warning } from "../lib/warnings.ts";

export const usage = `Usage: theme-tuner.ts check [options] <directory>

Checks the Theme whose files are in <directory> for the mistakes that break
it, and prints each one with its file and line. It also warns about each text
with less than 4.5:1 contrast on its background, in each mode the Theme offers.

Options:
  --json              Print the findings as JSON.
  --checkout <dir>    The Educates checkout to read the theme tokens and their
                      values from. By default, the one this tool is in.

Exit status: 0 when the Theme is sound, warnings or not, 1 when it has a
mistake, 2 when the command line is misused.
`;

export async function run(args: string[]): Promise<number> {
  const { values, positionals } = parseCommandLine({
    args,
    allowPositionals: true,
    options: {
      json: { type: "boolean", default: false },
      checkout: { type: "string", default: ownCheckout },
    },
  });
  const directory = await themeDirectory(positionals);
  await requireCheckout(values.checkout);
  const theme = await readTheme(directory);
  const mistakes = mistakesIn(theme, await readTokens(values.checkout));
  const warnings = warningsIn(theme, await readPageStyles(values.checkout));
  const sound = mistakes.length === 0;
  process.stdout.write(
    values.json ? `${JSON.stringify({ sound, mistakes, warnings }, null, 2)}\n` : asText(directory, mistakes, warnings),
  );
  return sound ? exitCodes.success : exitCodes.failure;
}

async function themeDirectory(positionals: string[]): Promise<string> {
  if (positionals.length !== 1) throw new UsageError("give the directory of one Theme");
  const [directory] = positionals;
  const found = await stat(directory).catch(() => undefined);
  if (!found?.isDirectory()) throw new UsageError(`${directory} is not a directory`);
  return directory;
}

function asText(directory: string, mistakes: Mistake[], warnings: Warning[]): string {
  const line = (label: string, { file, line, message }: Mistake | Warning) => {
    const place = file === null ? directory : join(directory, file);
    return `${place}${line === null ? "" : `:${line}`}: ${label}${message}\n`;
  };
  const lines = [
    ...mistakes.map((mistake) => line("", mistake)),
    ...warnings.map((warning) => line("warning: ", warning)),
  ];
  const and = warnings.length > 0 ? `, and ${count(warnings.length, "warning")}` : "";
  return `${lines.join("")}${count(mistakes.length, "mistake")} found${and}.\n`;
}

function count(number: number, name: string): string {
  return `${number || "No"} ${name}${number === 1 ? "" : "s"}`;
}
