// Goes through the steps of the check, each on a page of its own.

import { once } from "node:events";
import { withTuner, type Opened } from "./opened.ts";
import { steps, type Step } from "./steps.ts";
import { writeTheme } from "./theme.ts";
import { TunerPage } from "./tuner-page.ts";
import { within } from "./waiting.ts";

export interface Result {
  // The name of a step.
  name: string;
  // What is wrong, in the order it was found.
  mistakes: string[];
}

// The most seconds that a step takes, and all of them together. Both are far
// more than they need, on a machine which is busy too.
const longestStep = 90;
const longest = 360;

// Opens the tuner in the given Chrome, and reports the result of each step once
// it is known. When it is interrupted, or takes too long, it throws once
// everything is stopped.
export async function runSteps(chrome: string, report: (result: Result) => void): Promise<void> {
  const interruption = new AbortController();
  const reason = new Error("interrupted, so the steps which aren't above weren't checked");
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) process.once(signal, () => interruption.abort(reason));
  const interrupted = once(interruption.signal, "abort").then(() => {
    throw reason;
  });
  interrupted.catch(() => {});
  await withTuner(chrome, interruption.signal, async (opened) => {
    const reported = new Set<string>();
    let isOver = false;
    const all = async () => {
      for (const step of steps) {
        const mistakes = await mistakesOf(step, opened, reported);
        if (isOver) return;
        report({ name: step.name, mistakes });
      }
    };
    const late = `stopped after ${longest} seconds, so the steps which aren't above weren't checked`;
    try {
      await Promise.race([interrupted, within(longest, all(), late)]);
    } finally {
      isOver = true;
    }
  });
}

// Each step starts with the Theme as it was at first, and in a browser context
// of its own, so that it finds no change made by another one. What goes wrong in
// the web browser while the page opens does so for every step, so each problem is
// reported once, by the first.
async function mistakesOf(step: Step, { browser, address, theme }: Opened, reported: Set<string>): Promise<string[]> {
  const mistakes: string[] = [];
  let isOver = false;
  const mistake = (text: string) => {
    if (!isOver) mistakes.push(text);
  };
  let tuner: TunerPage | undefined;
  try {
    await writeTheme(theme);
    const context = await browser.createBrowserContext();
    const work = async () => {
      tuner = await TunerPage.open(context, address);
      await step.run({ tuner, theme, mistake });
    };
    try {
      await within(longestStep, work(), `this wasn't done after ${longestStep} seconds`);
    } finally {
      // This also ends what is left of a step which took too long, and whose
      // mistakes from now on are about the page being gone.
      isOver = true;
      await context.close();
    }
  } catch (error) {
    mistakes.push((error as Error).message);
  }
  for (const problem of new Set(tuner?.problems)) {
    if (!reported.has(problem)) mistakes.push(problem);
    reported.add(problem);
  }
  return mistakes;
}
