// Saves to Themes nobody thought of. They are made from a seed, and what each
// save does is judged by reading the files apart from the tool.
//
// To try many more than CI does, run
//
//   CASES=5000 SEED=1 node --test hack/theme-tuner/test/tune-save-generated.test.ts

import assert from "node:assert/strict";
import { readdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { inspect } from "node:util";
import { temporaryDirectory } from "./command-line.ts";
import { partsOf, plain, selectorsOf, type Part } from "./css.ts";
import {
  bootstrap as bootstrapStylesheet,
  copiedCheckout,
  openDefaults,
  roleStylesheets,
  stylesheetsIn,
  withLineAfter,
} from "./defaults.ts";
import {
  generatedDefaultsChanges,
  generatedTheme,
  isColor,
  randomFrom,
  rootSelectors,
  stylesheets,
  tokens,
  type GeneratedTheme,
} from "./generated-theme.ts";
import { leadsTo, tripletOf } from "./page-colors.ts";
import { applied, askForDiff, confirm, diffOf, filesIn, type Changes, type Files } from "./saving.ts";
import { openTuner, type Tuner } from "./tuner.ts";

const firstSeed = Number(process.env.SEED ?? 1);
const cases = Number(process.env.CASES ?? 80);

type Mode = "light" | "dark";
const modes = ["light", "dark"] as const;
const modesProperty = "--educates-color-modes";
const accent = "--educates-color-accent";
const strongAccent = "--educates-color-accent-strong";

test(`${cases} saves to generated Themes leave all else as it was, from seed ${firstSeed}`, async (t) => {
  const directory = await temporaryDirectory(t, {});
  const tuner = await openTuner(t, directory);
  const pages = JSON.parse((await tuner.ask("/api/tokens")).text).pages as Pages;
  const failures: string[] = [];
  let saves = 0;
  for (let seed = firstSeed; seed < firstSeed + cases; seed += 1) {
    const theme = generatedTheme(randomFrom(seed));
    try {
      saves += (await saveOne(tuner, directory, theme, pages)) ? 1 : 0;
    } catch (error) {
      const input = inspect({ changes: theme.changes, files: theme.files }, { depth: null, maxStringLength: null });
      failures.push(`SEED=${seed} CASES=1: ${(error as Error).message}\n${input}`);
      if (failures.length === 5) break;
    }
  }
  assert.equal(failures.length, 0, `these saves went wrong:\n\n${failures.join("\n\n")}`);
  // Else the Themes would hardly test anything.
  assert.ok(saves > cases * 0.8, `only ${saves} of ${cases} were saved`);
});

test(`saves to Educates' own defaults give each triplet the colour of its accent, from seed ${firstSeed}`, async (t) => {
  const copy = await copiedCheckout(t);
  const tuner = await openDefaults(t, copy);
  const css = await stylesheetsIn(copy);
  const triplets = [accent, strongAccent].map((name) => tokens[name].triplet);
  const bootstrap = declarationsOf({ css: await readFile(join(copy, bootstrapStylesheet), "utf8") }, "css").filter(
    ({ name }) => triplets.includes(name),
  );
  const refused: number[] = [];
  const count = Math.ceil(cases / 4);
  for (let seed = firstSeed; seed < firstSeed + count; seed += 1) {
    const random = randomFrom(seed);
    // The stylesheets can give the triplets a value already.
    const before = { ...css };
    for (const [name, mode] of [[accent, "light"], [accent, "dark"], [strongAccent, "light"], [strongAccent, "dark"]] as const) {
      if (random.chance(0.6)) continue;
      const line = `${tokens[name].triplet}: ${random.of(["160, 82, 45", "1,2,3"])};`;
      for (const file of roleStylesheets) before[file] = withLineAfter(before[file], name, mode, line);
    }
    for (const [file, content] of Object.entries(before)) await writeFile(join(copy, file), content);
    const { tokens: changed = {} } = generatedDefaultsChanges(random);

    const answer = await askForDiff(tuner, { tokens: changed });
    const where = `SEED=${seed}: ${inspect(changed)}`;
    const isSaved = answer.status === 200;
    if (isSaved) assert.equal((await confirm(tuner, JSON.parse(answer.text))).status, 200);
    else refused.push(seed);
    const after = await stylesheetsIn(copy);
    for (const file of roleStylesheets) {
      const shown = (files: Files, mode: Mode) => (name: string) =>
        shownIn([...bootstrap, ...declarationsOf(files, file)], name, { light: {}, dark: {} }, mode).value;
      const unread: string[] = [];
      for (const mode of modes) {
        // What the page is to have for a property. An accent which changes takes
        // its triplet with it.
        const wanted = (name: string): string | undefined => {
          const follows = [accent, strongAccent].find((token) => tokens[token].triplet === name && changed[token]?.[mode]);
          return follows ? tripletOf(follows, wanted) : (changed[name]?.[mode] ?? shown(before, mode)(name));
        };
        for (const name of [accent, strongAccent]) {
          const color = tripletOf(name, wanted);
          if (color === undefined) unread.push(`${name} in ${mode} mode`);
          else if (isSaved) assert.equal(tripletOf(name, shown(after, mode)), color, `${name} in ${mode} mode in ${file}, ${where}`);
        }
      }
      // An accent which follows a header that follows it has no colour.
      assert.equal(unread.length === 0, isSaved, `${unread}: ${answer.text} ${where}`);
    }
  }
  assert.ok(refused.length < count * 0.5, `${refused.length} of ${count} were refused`);
});

// What the tuner says each page has without the Theme.
type Own = Record<Mode, Record<string, { value: string }>>;
type Pages = Record<string, { stylesheet: string; own: Own }>;

// Saves the changes, and checks what the files and pages then have. It returns
// false for a save which was refused with a good reason.
async function saveOne(tuner: Tuner, directory: string, theme: GeneratedTheme, pages: Pages): Promise<boolean> {
  const { files, changes, isBroken } = theme;
  for (const name of await readdir(directory)) await rm(join(directory, name));
  for (const [name, css] of Object.entries(files)) await writeFile(join(directory, name), css);

  const answer = await askForDiff(tuner, changes);
  if (isBroken && answer.status === 409) {
    assert.match(answer.text, /workshop-dashboard\.css.* has no end\. Close it first\./);
    return false;
  }
  assert.equal(answer.status, 200, answer.text);
  const diff = JSON.parse(answer.text) as Awaited<ReturnType<typeof diffOf>>;
  const shown = { ...files };
  for (const { file, diff: text } of diff.files) shown[file] = applied(files[file] ?? "", text);
  const saved = await confirm(tuner, diff);
  assert.equal(saved.status, 200, saved.text);
  const after = await filesIn(directory);
  assert.deepEqual(after, sorted(shown), "what was written isn't the diff");
  // Where another rule hides a value, the page doesn't tell the next save that it
  // is there already.
  const isHidden = diff.notes.some((note) => note.includes("won't show in"));
  if (!isHidden) assert.deepEqual((await diffOf(tuner, changes)).files, [], "the same changes write something again");

  const followed = requireTriplets(files, after, changes, diff.notes, pages);
  for (const name of Object.keys(after)) {
    if (stylesheets.includes(name)) requireRestKept(files[name] ?? "", after[name], name, changes, followed[name]);
    else assert.equal(after[name], files[name], `${name} changed`);
  }
  requireShown(files, after, changes, diff.notes, pages, Object.values(followed).flat());
  const unread = diff.notes.filter((note) => /--educates-terminal-\S+ is var\(--loop(?:-too)?, .*teal\)+, which/.test(note));
  assert.deepEqual(unread, [], "a terminal colour which a browser reads is said to be none");
  return true;
}

// Requires that the triplet of an accent is the accent's colour in every mode the
// page offers, or that a note says it can't be, once the save gives one of the two
// another value in any of them, and that it stays as it was otherwise. It returns
// the triplets which have to follow, by the stylesheet.
function requireTriplets(
  before: Files,
  after: Files,
  { modes, tokens: changed = {} }: Changes,
  notes: string[],
  pages: Pages,
): Record<string, string[]> {
  const hidden = notes.flatMap((note) => /^The value saved for (\S+ won't show in \w+) mode/.exec(note)?.[1] ?? []);
  return Object.fromEntries(Object.values(pages).map(({ stylesheet: file, own }) => {
    const [old, made] = [declarationsOf(before, file), declarationsOf(after, file)];
    const offered = modesOf(made);
    const followed = Object.entries(tokens).flatMap(([name, { triplet }]) => {
      if (!triplet) return [];
      const inMode = (declarations: Part[], mode: Mode) => {
        const values = (name: string) => shownIn(declarations, name, own, mode).value;
        // A value which doesn't show, as a note says, can be the one it refers to.
        const isHidden = hidden.some((what) => {
          const [other, , , , shownIn] = what.split(" ");
          return shownIn === mode && (other === name || leadsTo(name, other, values));
        });
        const channels = values(triplet)?.split(/ ?, ?/).join(", ");
        return { value: values(name), color: tripletOf(name, values), triplet: channels, isHidden };
      };
      const shown = offered.map((mode) => ({ mode, was: inMode(old, mode), is: inMode(made, mode) }));
      const isGiven = Object.values(changed[name] ?? {}).some((value) => value !== null);
      const isMoved = shown.some(({ was, is }) => was.color !== is.color || (!is.color && was.value !== is.value));
      const isWritten = (name in changed || modes !== undefined) && shown.some(({ was, is }) => was.triplet !== is.triplet);
      const follows = isGiven || isMoved || isWritten;
      // A value which doesn't show in one mode can have moved the accent there.
      const isUnclear = shown.some(({ is }) => is.isHidden);
      for (const { mode, was, is } of shown) {
        const where = `${triplet} in ${mode} mode in ${file}`;
        if (is.isHidden) continue;
        if (!follows) assert.ok(isUnclear || is.triplet === was.triplet, `${where} changed`);
        else if (is.color === undefined) assert.equal(is.triplet, was.triplet, `${where} changed for ${is.value}`);
        else if (!hidden.includes(`${triplet} won't show in ${mode}`)) {
          assert.equal(is.triplet, is.color, `${where} is ${is.triplet}, and ${name} is ${is.color}`);
        }
      }
      return follows || isUnclear ? [triplet] : [];
    });
    return [file, followed];
  }));
}

// Requires that a stylesheet has all it had, in the same order, but for the
// tokens which were changed and the triplets which have to follow one. A rule for
// a mode's values can be new.
function requireRestKept(before: string, after: string, file: string, changes: Changes, followed: string[]): void {
  const asked = new Set([...namesOf(changes), ...followed]);
  // Other modes ask for the dark value of other colours too.
  const colors = changes.modes ? Object.keys(tokens).filter((name) => isColor(name) && !(name in changes.tokens!)) : [];
  const added = new Set(colors.flatMap((name) => [name, tokens[name].triplet ?? name]));
  const [old, made] = [partsOf(before), partsOf(after)];
  const isEdited = ({ name, within }: Part) => (asked.has(name) || added.has(name)) && modeOfRule(within) !== undefined;

  const rest = (parts: Part[]) => withoutEmptyRules(parts.filter((part) => !isEdited(part)));
  const [restBefore, restAfter] = [rest(old), rest(made)];
  assert.deepEqual(restAfter.parts.map(textOf), restBefore.parts.map(textOf), `the rest of ${file} changed`);
  assert.ok(restAfter.empty >= restBefore.empty, `${file} lost a rule`);

  // Those which other modes only add keep the values they had.
  const kept = (parts: Part[]) => parts.filter((part) => isEdited(part) && !asked.has(part.name)).map(textOf);
  assert.ok(isWithin(kept(old), kept(made)), `${file} lost ${inspect(kept(old))} among ${inspect(kept(made))}`);
  // A rule which is for something else too is given nothing it didn't have.
  const shared = (parts: Part[]) => parts.filter((part) => isEdited(part) && !isForPage(part.within)).map(({ name }) => name);
  assert.ok(isWithin(shared(made), shared(old)), `a rule of ${file} which isn't for the page alone was added to`);
}

const textOf = ({ kind, text, within }: Part) => `${kind} ${[...within, text].join(" > ")}`;

function namesOf({ modes, tokens: changed = {} }: Changes): string[] {
  return [...(modes ? [modesProperty] : []), ...Object.keys(changed).flatMap((name) => [name, tokens[name].triplet ?? name])];
}

// The rules which a save makes.
const madeRules = [":root", '[data-bs-theme="dark"]', ':root[data-bs-theme="dark"]'];

// The parts without the rules for a mode's values which hold nothing.
function withoutEmptyRules(parts: Part[]): { parts: Part[]; empty: number } {
  const isEmpty = ({ kind, text }: Part, index: number) =>
    kind === "open" && parts[index + 1]?.kind === "close" && madeRules.includes(text);
  const empty = parts.filter(isEmpty).length;
  return { parts: parts.filter((part, index) => !isEmpty(part, index) && !(index > 0 && isEmpty(parts[index - 1], index - 1))), empty };
}

// Whether the items of one list are all in another, in the same order.
function isWithin(items: string[], list: string[]): boolean {
  let from = 0;
  return items.every((item) => (from = list.indexOf(item, from) + 1) > 0);
}

// The mode whose values the rule holds which `within` opens, if any.
function modeOfRule(within: string[]): Mode | undefined {
  if (within.length !== 1 || within[0].startsWith("@")) return undefined;
  const selectors = selectorsOf(within[0]);
  if (selectors.includes(":root")) return "light";
  return selectors.some((selector) => rootSelectors[selector]?.light === false) ? "dark" : undefined;
}

const isForPage = (within: string[]) => selectorsOf(within[0]).every((selector) => selector in rootSelectors);

// Requires that the pages show the values which were saved, or that a note says
// they don't, and that they keep every other value.
function requireShown(
  before: Files,
  after: Files,
  changes: Changes,
  notes: string[],
  pages: Pages,
  followed: string[],
): void {
  const changed = changes.tokens!;
  const hidden = new Set<string>();
  for (const file of stylesheets) {
    const { own } = Object.values(pages).find(({ stylesheet }) => stylesheet === file)!;
    const [old, made] = [declarationsOf(before, file), declarationsOf(after, file)];
    const offered = modesOf(made);
    assert.deepEqual(offered, changes.modes ?? modesOf(old), `${file} offers other modes`);
    for (const mode of offered) {
      for (const [name, { files, triplet }] of Object.entries(tokens)) {
        const { value: has, within: hasFrom } = shownIn(made, name, own, mode);
        const where = `${name} in ${mode} mode in ${file}`;
        // A Theme for dark mode alone has the light value there, unless it has a
        // dark one.
        // It can be one in a rule for both which counts for more in dark mode.
        const hasDark =
          old.some((part) => [name, triplet].includes(part.name) && modeOfRule(part.within) !== "light") ||
          shownIn(old, name, own, "dark").from !== shownIn(old, name, own, "light").from;
        const follows = mode === "dark" && offered.length === 1 && !changes.modes && !hasDark;
        const change = changed[name] ?? {};
        const value = change[mode] === undefined && follows ? change.light : change[mode];
        if (value === undefined || !files.includes(file)) {
          const { value: had, within } = shownIn(old, name, own, mode);
          const isLeftAlone = within !== undefined && modeOfRule(within) === undefined;
          const isBoundToLight = mode === "dark" && (change.light !== undefined || (changes.modes && !isLeftAlone));
          if (!isBoundToLight) assert.equal(has, had, `the value of ${where} changed`);
          // Dark mode has a value of its own beside the light one of a colour.
          const isOfLight = hasFrom !== undefined && modeOfRule(hasFrom) === "light" && offered.length === 2;
          if (isBoundToLight && isOfLight && isColor(name) && files.includes(file) && has !== had) {
            hidden.add(`${name} ${mode} ${file}: ${has}, the light value`);
          }
          continue;
        }
        const wanted = value ?? [own, ...Object.values(pages).map(({ own }) => own)].find((own) => own[mode][name])?.[mode][name].value;
        if (has !== wanted && !(value === null && has === undefined)) hidden.add(`${name} ${mode} ${file}: ${has}`);
      }
    }
  }
  for (const [, name, mode] of notes.map((note) => /^The value saved for (\S+) won't show in (\w+) mode/.exec(note) ?? [])) {
    const asked = Object.entries(changed).find(([token]) => token === name || tokens[token].triplet === name)?.[1];
    const isSaved = asked?.[mode as Mode] !== undefined || (mode === "dark" && (asked?.light !== undefined || changes.modes));
    assert.ok(!mode || isSaved || followed.includes(name), `a note speaks of ${name} in ${mode} mode, which wasn't saved`);
    const isShown = changed[name]?.[mode as Mode] !== undefined && ![...hidden].some((what) => what.startsWith(`${name} ${mode} `));
    assert.ok(!isShown, `the pages show ${name} in ${mode} mode, and a note says they don't`);
  }
  // No rule here outweighs one for `:root[data-bs-theme="dark"]`.
  const outweighed = notes.filter((note) => note.includes("counts for more"));
  assert.deepEqual(outweighed, [], "a note gives a reason which isn't so");
  for (const what of hidden) {
    const [name, mode] = what.split(" ");
    const isSaid = notes.some((note) => note.startsWith(`The value saved for ${name} won't show in ${mode} mode`));
    assert.ok(isSaid, `the page doesn't show what was saved, and no note says so: ${what}`);
  }
}

// The declarations which a page gets from its stylesheet and those it imports.
function declarationsOf(files: Files, file: string): Part[] {
  const parts = partsOf(files[file] ?? "");
  const imported = parts
    .filter(({ kind, text }) => kind === "statement" && text.startsWith("@import"))
    .flatMap(({ text }) => partsOf(files[/[\w-]+\.css/.exec(text)?.[0] ?? ""] ?? ""));
  return [...imported, ...parts].filter(({ kind }) => kind === "declaration");
}

// The value the page's root element has for a custom property, or undefined for
// none. Educates' own is that of a rule for `:root` before all of these.
// It comes with the Theme's declaration it is from, when it is from one, and what
// opens that one's rule.
function shownIn(declarations: Part[], name: string, own: Own, mode: Mode): { value?: string; from?: Part; within?: string[] } {
  let taken: { value: string; weight: number; from?: Part } =
    name in own[mode] ? { value: own[mode][name].value, weight: 10 } : { value: "initial", weight: 0 };
  for (const part of declarations) {
    if (part.name !== name || part.within.length !== 1 || part.ignored) continue;
    const matching = selectorsOf(part.within[0]).map((selector) => rootSelectors[selector]?.[mode] || 0);
    const weight = Math.max(...matching) + (part.important ? 1000 : 0);
    if (Math.max(...matching) > 0 && weight >= taken.weight) taken = { value: part.value, weight, from: part };
  }
  return { value: taken.value === "initial" ? undefined : taken.value, from: taken.from, within: taken.from?.within };
}

function modesOf(declarations: Part[]): Mode[] {
  const declared = declarations.findLast(({ name, within }) => name === modesProperty && modeOfRule(within) === "light");
  const named = modes.filter((mode) => declared?.value.includes(mode));
  return named.length > 0 ? named : ["light"];
}

function sorted(files: Files): Files {
  return Object.fromEntries(Object.entries(files).sort(([a], [b]) => (a < b ? -1 : 1)));
}
