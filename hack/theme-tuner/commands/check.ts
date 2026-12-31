// `check <directory>`: says whether a Theme is sound, and names the file and
// line of each mistake which breaks it.

import { stat } from "node:fs/promises";
import { join } from "node:path";
import { ownCheckout, requireCheckout } from "../lib/checkout.ts";
import { exitCodes, parseCommandLine, UsageError } from "../lib/command.ts";
import { mistakesIn, type Mistake } from "../lib/mistakes.ts";
import { readTheme } from "../lib/theme.ts";
import { readTokens } from "../lib/tokens.ts";

export const usage = `Usage: theme-tuner.ts check [options] <directory>

Checks the Theme whose files are in <directory> for the mistakes that break
it, and prints each one with its file and line.

Options:
  --json              Print the findings as JSON.
  --checkout <dir>    The Educates checkout to read the theme tokens from. By
                      default, the one this tool is in.

Exit status: 0 when the Theme is sound, 1 when it has a mistake, 2 when the
command line is misused.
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
  const mistakes = mistakesIn(await readTheme(directory), await readTokens(values.checkout));
  const sound = mistakes.length === 0;
  process.stdout.write(values.json ? `${JSON.stringify({ sound, mistakes }, null, 2)}\n` : asText(directory, mistakes));
  return sound ? exitCodes.success : exitCodes.failure;
}

async function themeDirectory(positionals: string[]): Promise<string> {
  if (positionals.length !== 1) throw new UsageError("give the directory of one Theme");
  const [directory] = positionals;
  const found = await stat(directory).catch(() => undefined);
  if (!found?.isDirectory()) throw new UsageError(`${directory} is not a directory`);
  return directory;
}

function asText(directory: string, mistakes: Mistake[]): string {
  const lines = mistakes.map(({ file, line, message }) => {
    const place = file === null ? directory : join(directory, file);
    return `${place}${line === null ? "" : `:${line}`}: ${message}\n`;
  });
  const count = mistakes.length === 1 ? "1 mistake" : `${mistakes.length || "No"} mistakes`;
  return `${lines.join("")}${count} found.\n`;
}
