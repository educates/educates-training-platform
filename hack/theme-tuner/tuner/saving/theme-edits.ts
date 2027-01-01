// What saves the changes to a Theme: which of its three stylesheets have to say
// what for its pages to get what the previews show.

import { inEachMode, modeOf, modes, type Mode } from "../../lib/color-modes.ts";
import type { Page } from "../../lib/components.ts";
import { resolvedValue } from "../../lib/contrast.ts";
import { mistakesIn, type Mistake } from "../../lib/mistakes.ts";
import { readPageStyles } from "../../lib/page-styles.ts";
import type { Declaration } from "../../lib/stylesheet.ts";
import { readTheme, stylesheetOf, themeStylesheets, usedFiles, type Theme } from "../../lib/theme.ts";
import { readTokens, type Tokens } from "../../lib/tokens.ts";
import { catalogueOf, type Catalogue } from "../catalogue.ts";
import type { Sources } from "../previews.ts";
import { Refused } from "../refused.ts";
import {
  changedProperties,
  changeFor,
  darkFollowsLight,
  leavesTriplet,
  offeredModes,
  propertiesOf,
  type Changes,
} from "../values.ts";
import { notesOn } from "./notes.ts";
import { requireColors } from "./request.ts";
import type { Edits } from "./saves.ts";
import { ThemePage } from "./theme-page.ts";

// What is read to work the edits out: the Theme's files, and what Educates
// gives each page.
interface Read {
  theme: Theme;
  styles: Record<Page, Declaration[]>;
  tokens: Tokens;
  catalogue: Catalogue;
}

export async function themeEdits({ checkout, theme: directory }: Sources, changes: Changes): Promise<Edits> {
  const [theme, styles, tokens] = [await readTheme(directory), await readPageStyles(checkout), await readTokens(checkout)];
  requireKnown(changes, tokens);
  const read = { theme, styles, tokens, catalogue: catalogueOf(directory, theme, styles, tokens) };
  requireColors(read.catalogue, changes);
  const { edited, notes } = editedTheme(read, changes);

  const written = new Map<string, Buffer>();
  for (const name of themeStylesheets) {
    const { bytes } = edited.stylesheets.get(name) ?? {};
    if (!bytes || bytes.equals(theme.stylesheets.get(name)?.bytes ?? Buffer.alloc(0))) continue;
    requireWritable(theme, name);
    written.set(name, bytes);
    edited.sizes.set(name, bytes.length);
  }
  const used = [...usedFiles(theme)].map((name) => theme.stylesheets.get(name)).filter((sheet) => sheet !== undefined);
  return {
    directory,
    read: new Map(used.map(({ file, bytes }) => [file, bytes])),
    written,
    notes: [...new Set([...notes, ...addedMistakes(theme, edited, tokens)])],
    followUps: [],
  };
}

// The Theme with the changes in its stylesheets, and the notes on them.
//
// Educates' own value is had by taking the Theme's out, except where the page
// would then get another. Which those are only shows once all is done, and
// `writtenOut` names them from then on: they are changed where they stand.
function editedTheme(read: Read, changes: Changes, writtenOut = new Set<string>()): { edited: Theme; notes: string[] } {
  const { theme, styles, catalogue } = read;
  const edited: Theme = { ...theme, stylesheets: new Map(theme.stylesheets), sizes: new Map(theme.sizes) };
  const pages = (Object.keys(stylesheetOf) as Page[]).map((page) => {
    const themePage = new ThemePage(edited, stylesheetOf[page], styles[page]);
    return { page, themePage, goals: goalsFor(catalogue, changes, page, themePage) };
  });
  // What goes back to Educates' own is taken out of every stylesheet first,
  // since one can import another.
  const placeOf = (page: Page, name: string, mode: Mode) => `${page} ${name} ${mode}`;
  for (const { page, themePage, goals } of pages) {
    for (const { name, to } of goals) {
      for (const mode of modes) {
        if (to[mode] === null && !writtenOut.has(placeOf(page, name, mode))) themePage.remove(name, mode);
      }
    }
  }
  const found = new Set(writtenOut);
  for (const { page, themePage, goals } of pages) {
    if (changes.modes) themePage.declareModes(changes.modes);
    for (const goal of goals) {
      for (const mode of reach(goal, catalogue, page, themePage)) found.add(placeOf(page, goal.name, mode));
    }
    if (offeredModes(catalogue, changes, page).length === 2) {
      for (const name of giveDarkValues(catalogue, changes, page, themePage, goals)) found.add(placeOf(page, name, "dark"));
    }
  }
  if (found.size > writtenOut.size) return editedTheme(read, changes, found);
  const notes = pages.flatMap(({ page, themePage, goals }) => {
    const offered = offeredModes(catalogue, changes, page);
    const saved = goals.map((goal) => {
      const savedModes = offered.filter((mode) => goal.to[mode] !== undefined);
      return {
        name: goal.name,
        wanted: Object.fromEntries(savedModes.map((mode) => [mode, wantedBy(goal, catalogue, page, mode)])),
      };
    });
    const hidden = notesOn(saved, themePage.file, styles[page], { before: theme, after: edited });
    return [...hidden, ...leftTriplets(catalogue, changes, page, offered)];
  });
  return { edited, notes };
}

// What a page is to have for a property, in each mode: the value, null for
// Educates' own, or undefined for what it has now.
interface Goal {
  name: string;
  to: Record<Mode, string | null | undefined>;
  now: Record<Mode, string | undefined>;
  // Whether dark mode is to have the light value, with none of its own.
  darkFollows: boolean;
  // The token, where the property is its triplet.
  after?: string;
  // Whether the value is only written where the page doesn't have it already, as
  // for the triplet of an accent which is another colour through another token.
  ifMissing?: boolean;
}

function goalsFor(catalogue: Catalogue, changes: Changes, page: Page, themePage: ThemePage): Goal[] {
  const changed = inEachMode((mode) => changedProperties(catalogue, changes, page, mode));
  const offersDark = offeredModes(catalogue, changes, page).includes("dark");
  // One value can't be for both modes where the page is to have two, as for a
  // reference to a token which has two.
  const goalFor = (goal: Goal): Goal => {
    const [light, dark] = modes.map((mode) => writtenFor(goal, catalogue, page, mode));
    return { ...goal, darkFollows: goal.darkFollows && (light === dark || !offersDark) };
  };
  return catalogue.tokens.flatMap((token): Goal[] => {
    const { name, triplet } = token;
    const to = inEachMode((mode) => changeFor(catalogue, changes, token, page, mode));
    const toTriplet = inEachMode((mode) => (triplet && to[mode] !== null ? changed[mode][triplet] : to[mode]));
    const isChanged = isGiven(to);
    if (!isChanged && !isGiven(toTriplet)) return [];
    const darkFollows =
      changes.tokens[name]?.dark === undefined && to.dark !== undefined && darkFollowsLight(catalogue, changes, token, page);
    const nowOf = (name: string) => inEachMode((mode) => themePage.value(name, mode));
    const goal = { name, to, now: nowOf(name), darkFollows };
    if (!triplet) return [goalFor(goal)];
    const hasDark = themePage.given(triplet).some(({ rule }) => modeOf(rule) === "dark");
    const ofTriplet = goalFor({
      name: triplet,
      to: toTriplet,
      now: nowOf(triplet),
      darkFollows: offersDark ? darkFollows && !hasDark : darkFollows || to.dark === undefined,
      after: name,
      ifMissing: !isChanged,
    });
    return isChanged ? [goalFor(goal), ofTriplet] : [ofTriplet];
  });
}

const isGiven = (to: Goal["to"]) => modes.some((mode) => to[mode] !== undefined);

// The value a page is to have for a property in a mode, or undefined for none.
function wantedBy({ name, to, now }: Goal, catalogue: Catalogue, page: Page, mode: Mode): string | undefined {
  const { [mode]: value } = to;
  if (value === undefined) return now[mode];
  return value ?? catalogue.pages[page].own[mode][name]?.value;
}

// The same as it is written into a stylesheet. Educates' own value can then be
// that of another page.
function writtenFor(goal: Goal, catalogue: Catalogue, page: Page, mode: Mode): string | undefined {
  return goal.to[mode] === null ? ownValue(catalogue, page, goal.name, mode) : wantedBy(goal, catalogue, page, mode);
}

// Gives a page what it is to have for a property. It returns the modes in which
// it had to write Educates' own value.
function reach(goal: Goal, catalogue: Catalogue, page: Page, themePage: ThemePage): Mode[] {
  const { name, to, darkFollows, after, ifMissing } = goal;
  const writtenOut: Mode[] = [];
  for (const mode of modes) {
    if (mode === "dark" && darkFollows) continue;
    const wanted = wantedBy(goal, catalogue, page, mode);
    // The Theme's light value, or a stylesheet it imports, can give a property
    // which isn't to be changed, or is to be Educates' own, another value than
    // that. It is then written out.
    if ((typeof to[mode] !== "string" || ifMissing) && themePage.value(name, mode) === wanted) continue;
    themePage.set(name, mode, writtenFor(goal, catalogue, page, mode) ?? "initial", after);
    if (to[mode] === null) writtenOut.push(mode);
  }
  return writtenOut;
}

// The notes on the triplets which can't follow their accents.
function leftTriplets(catalogue: Catalogue, changes: Changes, page: Page, offered: Mode[]): string[] {
  return catalogue.tokens.flatMap((token) =>
    offered
      .filter((mode) => leavesTriplet(catalogue, changes, token, page, mode))
      .map((mode) => {
        const resolved = resolvedValue(token.name, propertiesOf(catalogue, changes, page, mode));
        const problem = "unset" in resolved ? resolved.unset : `${resolved.value} is written in a way the tuner can't read`;
        const kept = catalogue.pages[page].values[mode][token.triplet!]?.value;
        const reason = `since ${problem}, and stays at ${kept}`;
        return `Bootstrap's ${token.triplet} can't follow ${token.name} in ${mode} mode, ${reason}.`;
      }),
  );
}

// Gives a dark value to each colour that is saved and has a light one alone, or
// to every such colour when the modes change, and returns their names. The check
// asks for it, even where it changes nothing or the page doesn't read the token.
function giveDarkValues(
  catalogue: Catalogue,
  changes: Changes,
  page: Page,
  themePage: ThemePage,
  goals: Goal[],
): string[] {
  const names: string[] = [];
  for (const { name, pages } of catalogue.tokens.filter(({ holds }) => holds === "color")) {
    const isReached = goals.some((goal) => goal.name === name);
    const given = themePage.given(name).map(({ rule }) => modeOf(rule));
    if (!(isReached || changes.modes) || !given.includes("light") || given.includes("dark")) continue;
    // One which isn't saved keeps what the page has for it.
    const kept = pages.includes(page) ? catalogue.pages[page].values.dark[name]?.value : undefined;
    const value = isReached ? themePage.value(name, "dark") : (kept ?? ownValue(catalogue, page, name, "dark"));
    themePage.set(name, "dark", value ?? "initial");
    names.push(name);
  }
  return names;
}

// Educates' own value of a property on a page, or that of the page which reads
// it.
function ownValue({ pages }: Catalogue, page: Page, name: string, mode: Mode): string | undefined {
  return [pages[page], ...Object.values(pages)].map(({ own }) => own[mode][name]).find((place) => place)?.value;
}

function requireKnown({ tokens: changed }: Changes, tokens: Tokens): void {
  const unknown = Object.keys(changed).find((name) => !tokens.has(name));
  if (unknown !== undefined) throw new Refused(`${unknown} isn't one of Educates' theme tokens, so undo its change.`);
}

// Refuses to put a stylesheet where the Theme has something else.
function requireWritable(theme: Theme, name: string): void {
  const sheet = theme.stylesheets.get(name);
  if (sheet && /^(?:\xff\xfe|\xfe\xff)/.test(sheet.bytes.toString("latin1", 0, 2))) {
    throw new Refused(`${name} is written in UTF-16, which the tuner doesn't write. Convert it to UTF-8 first.`);
  }
  if (sheet) return;
  if (theme.leftOut.includes(name)) {
    throw new Refused(`${name} isn't a regular file, but a directory or a symbolic link, so the tuner doesn't write to it.`);
  }
  // Some file systems take names which differ in case alone for the same.
  const present = [...theme.sizes.keys(), ...theme.leftOut].find((other) => other.toLowerCase() === name);
  if (present !== undefined) throw new Refused(`The Theme has ${present}, which ${name} would replace. Rename it first.`);
}

// The mistakes which the check would find after a save and doesn't find now. It
// refuses a save that has any when the Theme passes the check.
function addedMistakes(theme: Theme, edited: Theme, tokens: Tokens): string[] {
  const textOf = ({ file, message }: Mistake) => `${file === null ? "" : `${file}: `}${message}`;
  const known = mistakesIn(theme, tokens).map(textOf);
  const added = [...new Set(mistakesIn(edited, tokens).map(textOf))].filter((text) => !known.includes(text));
  if (added.length > 0 && known.length === 0) {
    throw new Refused(`With these changes the Theme would no longer pass the check:\n${added.join("\n")}`);
  }
  return added;
}
