// What repeats Educates' own values outside its stylesheets, and so can be wrong
// once a save changed them: the themes page of the user docs, and the operator's
// test of the default Theme.

import { hexOf } from "../../brand/color.ts";
import { defaultDashboardTheme, operatorThemeTest, themesPage } from "../../lib/checkout.ts";
import type { Mode } from "../../lib/color-modes.ts";
import { readColor, type Color } from "../../lib/colors.ts";
import { tokenColor } from "../../lib/contrast.ts";
import { comparable, type Catalogue, type CatalogueToken } from "../catalogue.ts";

const modes = ["light", "dark"] as const;

// The mode which each section of the themes page gives Educates' values for, by
// its label. The section on the terminals gives those of xterm.js instead.
const sections: Record<string, Mode> = {
  "workshop-theme-role-tokens": "light",
  "workshop-theme-component-tokens": "light",
  "workshop-theme-color-modes": "dark",
  "educates-default-theme": "light",
};

// What to look at once the values went from those of one catalogue to those of
// another, given the text of the themes page.
export function followUpsOf(page: string, before: Catalogue, after: Catalogue): string[] {
  const entries = entriesIn(page);
  const changed = before.tokens.filter((token) => isWrittenAnew(token, before, after));
  const lines = entries.flatMap(({ line, mode, name, given }) => {
    const token = before.tokens.find((token) => token.name === name);
    if (!token) return [];
    const [was, is] = [before, after].map((catalogue) => valueOf(catalogue, token, mode));
    const old = given.find((text) => gives(text, was));
    if (old !== undefined && !gives(old, is)) {
      return [`${themesPage}:${line} gives ${old} for ${name} in ${mode} mode, which is ${textOf(is)} now.`];
    }
    if (!changed.includes(token) || given.some((text) => gives(text, is))) return [];
    return [`${themesPage}:${line} describes ${name}. See that it still holds.`];
  });
  const others = changed
    .filter((token) => !entries.some(({ name }) => name === token.name))
    .map(({ name }) => `${themesPage} has no entry for ${name}, but can describe it. See that it still holds.`);
  const isTested = changed.some(({ kind, places }) =>
    kind === "terminal" && Object.values(places!).flat().some(({ file }) => file === defaultDashboardTheme),
  );
  const checks = "checks the terminal colours of the default Theme, such as their contrast";
  return [...lines, ...others, ...(isTested ? [`${operatorThemeTest} ${checks}. Run it with make ci-operator.`] : [])];
}

// A line of the page for a token, and what is given there in code spans.
interface Entry {
  line: number;
  mode: Mode;
  name: string;
  given: string[];
}

function entriesIn(page: string): Entry[] {
  let mode: Mode | undefined;
  return page.split("\n").flatMap((text, index) => {
    const label = /^\(([\w-]+)\)=\s*$/.exec(text)?.[1];
    if (label !== undefined) mode = sections[label];
    if (mode === undefined) return [];
    const entry = { line: index + 1, mode };
    const [, cell, value] = /^\|\s*(--educates-[\w-]+)\s*\|\s*(.*?)\s*\|\s*$/.exec(text) ?? [];
    if (cell !== undefined) return [{ ...entry, name: cell, given: [value] }];
    const [, tokens, description] = /^\* ((?:(?:, | and )?``--educates-[\w-]+``)+) - (.*)$/.exec(text) ?? [];
    if (tokens === undefined) return [];
    const names = codeIn(tokens);
    const given = codeIn(description);
    // Several tokens in one line have a value each, in the same order.
    const givenFor = (index: number) => (names.length > 1 ? given.slice(index, index + 1) : given);
    return names.map((name, index) => ({ ...entry, name, given: givenFor(index) }));
  });
}

function codeIn(text: string): string[] {
  return [...text.matchAll(/``(.+?)``/g)].map(([, code]) => code);
}

// What the pages have for a token in a mode: its value as it is written, and
// its colour when it has one that can be read.
interface Value {
  text: string;
  color?: Color;
}

function valueOf(catalogue: Catalogue, { name, pages, holds }: CatalogueToken, mode: Mode): Value {
  const values = catalogue.pages[pages[0]].values[mode];
  const color = holds === "color" ? tokenColor(name, (name) => values[name]?.value) : undefined;
  return { text: values[name]?.value ?? "", color };
}

// Whether the stylesheets give a token another value, or its triplet, rather than
// one which it refers to.
function isWrittenAnew({ name, triplet, pages }: CatalogueToken, before: Catalogue, after: Catalogue): boolean {
  const written = (catalogue: Catalogue, mode: Mode) => {
    const values = catalogue.pages[pages[0]].values[mode];
    const color = triplet && values[triplet] ? `rgb(${values[triplet].value})` : null;
    return [values[name]?.value ?? null, color].map(comparable).join("\n");
  };
  return modes.some((mode) => written(before, mode) !== written(after, mode));
}

function gives(text: string, value: Value): boolean {
  const color = readColor(text);
  return text === value.text || (color !== undefined && textOf({ text, color }) === textOf(value));
}

function textOf({ text, color }: Value): string {
  if (!color) return text;
  if (color.alpha === 1) return hexOf(color.channels.map((channel) => channel / 255));
  return `rgba(${color.channels.map(Math.round).join(", ")}, ${Number(color.alpha.toFixed(3))})`;
}
