// The corner radii a page's styles give its buttons and its cards.

import type { Compound } from "./css.ts";
import { selectsButton } from "./page.ts";
import { Candidates, eachStyledSubject, type Occurrences, type Styles } from "./styles.ts";
import { customPropertiesUsedIn } from "./stylesheets.ts";

// What a radius is used for, in the order they are listed.
const radiusUses = ["buttons", "cards"] as const;

export interface Radius extends Occurrences {
  use: (typeof radiusUses)[number];
  // One length or percentage, in lowercase, such as 6px or 0.5rem.
  value: string;
}

const cardName = /(^|[-_])card$/i;

// What a rule whose selector's subject is `subject` rounds the corners of:
// buttons, or cards, which a class names, such as card or product-card, and
// not a part of one, such as card-header.
function radiusUseOf(subject: Compound): Radius["use"] | undefined {
  if (subject.pseudoElement) return undefined;
  if (selectsButton(subject)) return "buttons";
  if (subject.classes.some((name) => cardName.test(name))) return "cards";
  return undefined;
}

// A value of one length or percentage of 0 or more, as a radius token takes.
const oneLength = /^(0|\d*\.?\d+([a-z]+|%))$/i;

export function radiiOf(styles: Styles): Radius[] {
  const radii = new Candidates<Pick<Radius, "use" | "value">>();
  eachStyledSubject(styles, (subject, declarations, url, where) => {
    const use = radiusUseOf(subject);
    if (!use) return;
    for (const { property, value: declared } of declarations) {
      const value = styles.properties.resolve(declared).trim().toLowerCase();
      if (property !== "border-radius" || !oneLength.test(value)) continue;
      const via = customPropertiesUsedIn(declared)[0];
      radii.add(`${use} ${value}`, { use, value }, { url, where, property, ...(via && { via }) });
    }
  });
  return radii.ranked(({ use }) => radiusUses.indexOf(use));
}
