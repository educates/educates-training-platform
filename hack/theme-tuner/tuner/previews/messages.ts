// What the tuner's page and the previewed pages tell each other.

import type { Mode } from "../../lib/color-modes.ts";
import type { PageKind } from "../../lib/components.ts";

// What the tuner has a previewed page show.
export interface Shown {
  // The value of each custom property that is changed, on the root element of
  // the page, or "" for one which is left unset.
  properties: Record<string, string>;
  // Of those, the ones which the Theme may also set on the root element in a rule
  // the tuner leaves alone, such as one inside @media, each with the value, or
  // "", which the other rules give it. Where the page has another value, that
  // rule applies, and its value stays.
  asRead: Record<string, string>;
  // The values changed in rules for part of the page, for those of Educates'
  // own.
  rules: { selector: string; property: string; value: string }[];
  // The label of the component to outline, if any.
  outlined?: string;
  // Whether a click selects a component, rather than using the page.
  picking: boolean;
  // The parts of the page to show, by their ids.
  parts: string[];
}

// The event on its document by which the script of a previewed page, such as
// the dashboard's, learns what is shown now, once the custom properties are
// set. Its detail is a Shown.
export const shownEvent = "theme-tuner-shown";

// What a previewed page tells the tuner: that it is ready to be told what to
// show, with the name of its preview, or that a component of it was clicked,
// by the component's label.
export type Told =
  | { tell: "ready"; preview: string; page: PageKind; mode: Mode }
  | { tell: "picked"; component: string };
