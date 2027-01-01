// `check-components`: says whether the component map and the theme tokens of
// Educates agree, so that a token added, renamed or removed can't leave the map
// behind.

import { ownCheckout, requireCheckout, terminalTokens } from "../lib/checkout.ts";
import { exitCodes, parseCommandLine } from "../lib/command.ts";
import { components } from "../lib/components.ts";
import { tokenOf } from "../lib/contrast.ts";
import { readTokens, type Tokens } from "../lib/tokens.ts";

export const usage = `Usage: theme-tuner.ts check-components [options]

Checks that each theme token of Educates belongs to a component of the
component map, in hack/theme-tuner/lib/components.ts, and that each token the
map names is one. The declaration of the colour modes, --educates-color-modes,
is left out, since it colours nothing.

Options:
  --checkout <dir>    The Educates checkout to read the theme tokens from. By
                      default, the one this tool is in.

Exit status: 0 when they agree, 1 when they don't, 2 when the command line is
misused.
`;

export async function run(args: string[]): Promise<number> {
  const { values } = parseCommandLine({ args, options: { checkout: { type: "string", default: ownCheckout } } });
  await requireCheckout(values.checkout);
  const tokens = await readTokens(values.checkout);
  const mistakes = [...tokensWithoutComponent(tokens), ...componentsWithoutToken(tokens)];
  if (mistakes.length === 0) {
    process.stdout.write("The component map agrees with the theme tokens.\n");
    return exitCodes.success;
  }
  const count = mistakes.length === 1 ? "1 mistake" : `${mistakes.length} mistakes`;
  process.stdout.write(`${mistakes.join("\n")}\n${count} found.\n`);
  return exitCodes.failure;
}

// A terminal token which no stylesheet declares has only its place in the
// dashboard's source.
function* tokensWithoutComponent(tokens: Tokens): Generator<string> {
  const known = new Set(components.flatMap((component) => component.tokens));
  for (const { name, declarations } of tokens.values()) {
    if (known.has(name)) continue;
    const places = [...declarations.light, ...declarations.dark].map(({ file, line }) => `${file}:${line}`);
    for (const place of places.length > 0 ? places : [terminalTokens]) {
      yield `${place}: ${name} belongs to no component of the component map`;
    }
  }
}

function* componentsWithoutToken(tokens: Tokens): Generator<string> {
  for (const { label, tokens: own, pairs } of components) {
    const named = new Set([...own, ...pairs.flatMap(({ text, background }) => [text, ...background].map(tokenOf))]);
    for (const name of named) {
      if (tokens.has(name)) continue;
      yield `hack/theme-tuner/lib/components.ts: ${label} has ${name}, which isn't a theme token`;
    }
  }
}
