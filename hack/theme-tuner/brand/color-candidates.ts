// The colours a page gives the roles a Theme takes its colours from: in its
// metadata, its web app manifest, its custom properties, and the styles of its
// buttons, its links, its header and its background.

import { colorsIn, parseColor } from "./color.ts";
import type { Compound } from "./css.ts";
import { attribute, type MarkupElement } from "./html.ts";
import type { Manifest } from "./manifest.ts";
import { linksWithRel, metaNamed, selectsButton, selectsHeader, selectsRoot } from "./page.ts";
import { Candidates, eachStyledSubject, type CandidateLocation, type Occurrences, type Styles } from "./styles.ts";
import { appliesToLightScreen, customPropertiesUsedIn, selectsDarkMode } from "./stylesheets.ts";

// The roles a colour plays on a page, in the order they are listed.
const colorRoles = ["theme-color", "custom-property", "button", "link", "header", "background"] as const;
export type ColorRole = (typeof colorRoles)[number];

export interface Color extends Occurrences {
  role: ColorRole;
  // As "#rrggbb", in lowercase.
  value: string;
}

// The properties whose colours play each role a style rule can give.
const colorRoleProperties: Record<Exclude<ColorRole, "theme-color" | "custom-property">, string[]> = {
  button: ["background", "background-color", "border", "border-color"],
  link: ["color"],
  header: ["background", "background-color"],
  background: ["background", "background-color"],
};

// The role a rule plays whose selector's subject is `subject`: a button's, a
// link's, a header's, or the page's background.
function colorRoleOf(subject: Compound): keyof typeof colorRoleProperties | undefined {
  if (subject.pseudoElement) return undefined;
  if (selectsButton(subject)) return "button";
  if (subject.type === "a") return "link";
  if (selectsHeader(subject)) return "header";
  if (selectsRoot(subject)) return "background";
  return undefined;
}

export function colorsOf(document: MarkupElement, manifest: Manifest | undefined, styles: Styles): Color[] {
  const { pageUrl, rules, properties } = styles;
  const colors = new Candidates<Pick<Color, "role" | "value">>();
  const add = (role: ColorRole, value: string, location: CandidateLocation, count?: number) =>
    colors.add(`${role} ${value}`, { role, value }, location, count);

  for (const key of ["theme-color", "msapplication-TileColor"]) {
    for (const meta of metaNamed(document, key)) {
      const value = parseColor(attribute(meta, "content") ?? "");
      if (value && appliesToLightScreen([attribute(meta, "media") ?? ""])) {
        add("theme-color", value, { url: pageUrl, where: `meta name="${key}"` });
      }
    }
  }
  for (const link of linksWithRel(document, "mask-icon")) {
    const value = parseColor(attribute(link, "color") ?? "");
    if (value) add("theme-color", value, { url: pageUrl, where: 'link rel="mask-icon" color' });
  }
  const themeColor = parseColor(manifest?.themeColor ?? "");
  if (manifest && themeColor) add("theme-color", themeColor, { url: manifest.url, where: "theme_color" });

  // A custom property's colour counts as often as the styles use the
  // property, however many rules set it to that colour.
  const counted = new Set<string>();
  for (const { sheet, rule } of rules) {
    for (const { property, value } of rule.declarations) {
      if (!property.startsWith("--") || selectsDarkMode(rule.selector)) continue;
      const color = parseColor(properties.resolve(value));
      if (!color) continue;
      const uses = counted.has(`${property} ${color}`) ? 0 : properties.usesOf(property);
      counted.add(`${property} ${color}`);
      add("custom-property", color, { url: sheet.url, where: rule.selector, property }, uses);
    }
  }

  eachStyledSubject(styles, (subject, declarations, url, where) => {
    const role = colorRoleOf(subject);
    if (!role) return;
    for (const { property, value } of declarations) {
      if (!colorRoleProperties[role].includes(property)) continue;
      const via = customPropertiesUsedIn(value)[0];
      for (const color of colorsIn(properties.resolve(value))) {
        add(role, color, { url, where, property, ...(via && { via }) });
      }
    }
  });

  const background = parseColor(manifest?.backgroundColor ?? "");
  if (manifest && background) add("background", background, { url: manifest.url, where: "background_color" });

  return colors.ranked(({ role }) => colorRoles.indexOf(role));
}
