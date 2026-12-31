// `check-tuner`: opens the tuner in Chrome on a Theme of its own, and says
// whether it still works on the pages of Educates.

import { ownCheckout } from "../lib/checkout.ts";
import { exitCodes, parseCommandLine } from "../lib/command.ts";
import { runSteps } from "../tuner-check/run-steps.ts";
import { chromeAt, defaultChrome, puppeteer } from "../tuner-check/tools.ts";
import { previews, requireTools } from "../tuner/previews.ts";

export const usage = `Usage: theme-tuner.ts check-tuner [options]

Checks that the tuner works on the pages of Educates as they are now. It opens the
tuner in headless Chrome, on a Theme of its own, and goes through what a person
does there: it looks for every component on the pages, selects some with a click,
edits tokens in each way there is, and saves them. It prints a line for each
step, with what is wrong below it.

It needs what "tune" does with every preview open, Google Chrome, and the
packages of the session acceptance harness, in hack/harnesses/session-acceptance,
which have Puppeteer. It names what is missing, and starts nothing then.

Options:
  --chrome <path>     The Chrome to open the tuner in. By default, the one the
                      environment variable CHROME_PATH names, or else the one
                      installed at its usual place.

Exit status: 0 when nothing is wrong, 1 when something is or the check can't be
done, 2 when the command line is misused.
`;

export async function run(args: string[]): Promise<number> {
  const { values } = parseCommandLine({ args, options: { chrome: { type: "string", default: defaultChrome() } } });
  await requireTools(ownCheckout, previews, [puppeteer, chromeAt(values.chrome)]);
  const results = { ok: 0, WRONG: 0 };
  await runSteps(values.chrome, ({ name, mistakes }) => {
    const result = mistakes.length === 0 ? "ok" : "WRONG";
    results[result] += 1;
    process.stdout.write(`${result.padEnd(5)} ${name}\n${mistakes.map(indented).join("")}`);
  });
  const { ok, WRONG: wrong } = results;
  process.stdout.write(wrong === 0 ? `Nothing is wrong, in ${ok} steps.\n` : `${wrong} of ${ok + wrong} steps went wrong.\n`);
  return wrong === 0 ? exitCodes.success : exitCodes.failure;
}

const indented = (mistake: string) => `${mistake.trimEnd().replace(/^/gm, "        ")}\n`;
