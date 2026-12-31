// What the check goes through, in this order.

import { editing } from "./steps/editing.ts";
import { pages } from "./steps/pages.ts";
import { saving } from "./steps/saving.ts";
import type { TunerPage } from "./tuner-page.ts";

// One thing which a person does in the tuner, or has it do.
export interface Step {
  // What holds when nothing is wrong.
  name: string;
  // Goes through it on a page just opened, with the Theme as it was at first.
  // An error it throws is a mistake too, the last one.
  run(given: Given): Promise<void>;
}

export interface Given {
  tuner: TunerPage;
  // The directory of the Theme the tuner is open on.
  theme: string;
  // Reports something which is wrong, and goes on.
  mistake(text: string): void;
}

export const steps: Step[] = [...pages, ...editing, ...saving];
