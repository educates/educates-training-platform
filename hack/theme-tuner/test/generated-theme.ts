// Makes Themes, and changes to save to them, from a seed: the same ones each
// time for the same seed. They are written as people write stylesheets, each in
// its own way, with what is easy to misread in the places it can be in.

import type { Changes, Files } from "./saving.ts";

export interface Random {
  chance(share: number): boolean;
  below(count: number): number;
  of<T>(list: readonly T[]): T;
}

// The mulberry32 generator.
export function randomFrom(seed: number): Random {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = Math.imul(state ^ (state >>> 15), state | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
  const below = (count: number) => Math.floor(next() * count);
  return { chance: (share) => next() < share, below, of: (list) => list[below(list.length)] };
}

export const dashboard = "workshop-dashboard.css";
export const instructions = "workshop-instructions.css";
export const portal = "training-portal.css";
export const stylesheets = [dashboard, instructions, portal];

interface GeneratedToken {
  holds: "color" | "font" | "radius" | "terminal color" | "size";
  // The stylesheets it is saved in.
  files: string[];
  triplet?: string;
}

const session = [dashboard, instructions];

export const tokens: Record<string, GeneratedToken> = {
  "--educates-color-accent": { holds: "color", files: stylesheets, triplet: "--bs-primary-rgb" },
  "--educates-color-accent-strong": { holds: "color", files: stylesheets, triplet: "--bs-link-color-rgb" },
  "--educates-color-surface": { holds: "color", files: stylesheets },
  "--educates-color-header": { holds: "color", files: stylesheets },
  "--educates-font-sans": { holds: "font", files: stylesheets },
  "--educates-radius-card": { holds: "radius", files: stylesheets },
  "--educates-code-background": { holds: "color", files: session },
  "--educates-terminal-red": { holds: "terminal color", files: [dashboard] },
  "--educates-terminal-background": { holds: "terminal color", files: [dashboard] },
  "--educates-terminal-font-size": { holds: "size", files: [dashboard] },
};

export const isColor = (name: string) => tokens[name].holds.endsWith("color");

// Colours, with the triplet of each.
const channelsOf: Record<string, string> = {
  "#a0522d": "160, 82, 45",
  "#FFF": "255, 255, 255",
  teal: "0, 128, 128",
  "rgb(1 2 3)": "1, 2, 3",
  // `others` can set the property, to teal too or to no value.
  "var(--loop, teal)": "0, 128, 128",
};

// Colours which follow another token or a triplet, the first one a token which no
// Theme here sets and which isn't the same in both modes.
const following = [
  "var(--educates-color-ink)",
  "color-mix(in srgb, var(--educates-color-ink) 20%, black)",
  "var(--educates-color-header)",
  "color-mix(in srgb, var(--educates-color-accent) 80%, black)",
  "rgb(var(--bs-primary-rgb))",
];

const values: Record<GeneratedToken["holds"], string[]> = {
  color: [...Object.keys(channelsOf), ...following, "lab(40% 56.6 39)"],
  "terminal color": ["#dc322f", "#FDF6E3", "rgba(9, 105, 218, 0.2)", "rgb(1, 2, 3)", "var(--loop, teal)", "var(--loop-too, var(--loop, teal))"],
  font: ["system-ui", '"Open Sans", sans-serif', "'A } b; {', serif", '"x /* y */ z"', '"it\\"s", serif', "Ünica"],
  radius: ["0", "4px", "calc(1px + (2px * 3))"],
  size: ["14px", "13.5px"],
};

// The specificity with which each selector that names the page's root element
// does so, in each mode, or false where it is for the other mode.
export const rootSelectors: Record<string, { light: number | false; dark: number | false }> = {
  ":root": { light: 10, dark: 10 },
  html: { light: 1, dark: 1 },
  "html:root": { light: 11, dark: 11 },
  '[data-bs-theme="light"]': { light: 10, dark: false },
  '[data-bs-theme="dark"]': { light: false, dark: 10 },
  "[data-bs-theme=dark]": { light: false, dark: 10 },
  "[ data-bs-theme = 'dark' ]": { light: false, dark: 10 },
  ':root[data-bs-theme="dark"]': { light: false, dark: 20 },
  'html[data-bs-theme="dark"]': { light: false, dark: 11 },
};

const darkSelectors = Object.keys(rootSelectors).filter((selector) => rootSelectors[selector].light === false);

export interface GeneratedTheme {
  files: Files;
  changes: Changes;
  // Whether a stylesheet ends in the middle of something, or has a brace too
  // many, so that a save can be refused.
  isBroken: boolean;
}

export function generatedTheme(random: Random): GeneratedTheme {
  const files: Files = {};
  for (const name of stylesheets) if (random.chance(0.9)) files[name] = random.chance(0.04) ? "" : stylesheet(random);
  if (random.chance(0.3) && files[dashboard]) files[instructions] = files[portal] = files[dashboard];
  const imported = ["tokens.css", "fonts.css"].filter((name) => Object.values(files).some((css) => css.includes(name)));
  for (const name of imported) files[name] = stylesheet(random).replace(/@import[^;]*;/g, "");
  const isBroken = random.chance(0.15) && files[dashboard] !== undefined;
  if (!isBroken) return { files, changes: generatedChanges(random), isBroken };
  // Where a colour is given in what has no end, it is changed too.
  const color = random.chance(0.6) ? random.of(Object.keys(tokens).filter(isColor)) : undefined;
  files[dashboard] = color ? unfinished(random, files[dashboard], color) : broken(random, files[dashboard]);
  return { files, changes: generatedChanges(random, color), isBroken };
}

// The stylesheet with a rule for each mode which gives a colour, and which ends
// somewhere in the last one of them.
function unfinished(random: Random, css: string, color: string): string {
  const important = random.chance(0.5) ? " !important" : "";
  const declared = () => (random.chance(0.8) ? `${color}: ${random.of(values[tokens[color].holds])}` : "--mine: 1px");
  const rules = [`:root {\n  ${declared()}${important}`, `${random.of(darkSelectors)} {\n  ${declared()}`];
  const [closed, last] = random.chance(0.5) ? rules : rules.reverse();
  const end = `${last};\n  --mine: 2px;\n`;
  return `${css}\n${closed};\n}\n${end.slice(0, end.indexOf("{") + 1 + random.below(end.length - end.indexOf("{")))}`;
}

function broken(random: Random, css: string): string {
  const cut = css.slice(0, random.below(css.length));
  return random.of([cut, css.slice(0, css.lastIndexOf("}")), `${css}}`, `${css}/* open`, `${css}.z { color: red`, `}${css}`, `${css} "`]);
}

function generatedChanges(random: Random, first?: string): Changes {
  const changes: Changes = { tokens: {} };
  if (random.chance(0.15)) changes.modes = random.of([["light", "dark"], ["light"], ["dark"]]);
  for (let count = 1 + random.below(3); count > 0; count -= 1) {
    const name = (count === 1 && first) || random.of(Object.keys(tokens));
    const value = () => (random.chance(0.2) ? null : random.of(values[tokens[name].holds]));
    const isDark = random.chance(isColor(name) ? 0.45 : 0.1);
    changes.tokens![name] = {
      ...((!isDark || random.chance(0.6)) && { light: value() }),
      ...(isDark && { dark: value() }),
    };
  }
  return changes;
}

// Changes to the accents of Educates' own defaults, and to the tokens which they
// can follow.
export function generatedDefaultsChanges(random: Random): Changes {
  const plain = ["#a0522d", "#FFF", "teal", "rgb(1 2 3)"];
  const ink = ["var(--educates-color-ink)", "color-mix(in srgb, var(--educates-color-ink) 20%, black)"];
  const accent = [...plain, ...ink, "var(--educates-color-header)"];
  const strong = [...accent, "color-mix(in srgb, var(--educates-color-accent) 80%, black)", "rgb(var(--bs-primary-rgb))"];
  const changes: Changes = { tokens: {} };
  const change = (name: string, share: number, values: string[]) => {
    const modes = random.of([["light"], ["dark"], ["light", "dark"]]);
    if (random.chance(share)) changes.tokens![name] = Object.fromEntries(modes.map((mode) => [mode, random.of(values)]));
  };
  change("--educates-color-accent", 0.7, accent);
  change("--educates-color-accent-strong", 0.7, strong);
  change("--educates-color-header", 0.4, [...plain, ...ink]);
  change("--educates-color-ink", 0.3, plain);
  return changes;
}

const remarks = [
  "/* a */", "/**/", "/***/", "/* } */", "/* { */", "/* ; */", "/* :root { */", "/* it's */", '/* "q */', "/* ü */",
  "/* --educates-color-accent: red; */", "/* two\n   lines } */",
];

// What the Theme's author has for themselves, which no save is to touch.
const others = [
  "color: red", 'content: "}"', "--mine: 1px", "--mine: {a: b; c: d}", '--mine: "} :root {"', "--mine: [a;b]", "--mine:",
  '--mine: "a \\\n} c"', "--mine: 'a \\\n b'", "--mine: \\7d x", "--mine: a\\;b", "--Mine: X", "--educates-color-accentuate: 1",
  "--loop: var(--loop)", "--loop: var(--loop-too, teal)", "--loop-too: var(--loop, teal)",
  "background: url( 'a}b' )", "background: url(data:image/png;base64,AA==)", 'font: 12px/1.5 "A;B", serif',
];

function stylesheet(random: Random): string {
  const layout = random.of(["lines", "lines", "lines", "one line", "minified"] as const);
  const isRemarked = random.chance(0.6);
  const lineEnd = layout === "minified" ? "" : "\n";
  const indent = layout === "lines" ? random.of(["  ", "    ", "\t", ""]) : "";
  const names = [...Object.keys(tokens), ...Object.keys(tokens), "--bs-primary-rgb", "--bs-link-color-rgb"];

  const blocks = [
    ...repeated(random.below(3), () => rule(lightSelectors(), 0)),
    ...repeated(random.below(3), () => rule(random.of([...darkSelectors, '[data-bs-theme="dark"], .x']), 0)),
    ...repeated(random.below(4), otherBlock),
  ];
  if (random.chance(0.25)) blocks.sort(() => (random.chance(0.5) ? 1 : -1));
  const modes = random.of(["light dark", "light dark", "light dark", "light", "dark", '"dark light"', undefined]);
  if (modes) blocks.splice(random.chance(0.85) ? 0 : random.below(blocks.length + 1), 0, modesRule(modes));

  let css = random.chance(0.1) ? '@charset "utf-8";' + random.of(["\n", ""]) : "";
  if (random.chance(0.2)) css += random.of(remarks) + after();
  if (random.chance(0.1)) css += "@layer a, b;" + after();
  if (random.chance(0.15)) css += random.of(['@import url("tokens.css");', "@import url(tokens.css);"]) + after();
  if (random.chance(0.15)) css += "@import 'fonts.css';" + after();
  for (const block of blocks) css += block + after();
  if (random.chance(0.2)) css = css.trimEnd();
  const lineEnds = random.of(["\n", "\n", "\n", "\r\n", "mixed"]);
  if (lineEnds !== "\n") css = css.replace(/\n/g, () => (lineEnds === "mixed" && random.chance(0.5) ? "\n" : "\r\n"));
  return random.chance(0.08) ? `\ufeff${css}` : css;

  // What follows a statement, a rule or a declaration: what comes next can be on
  // the same line, with a comment between the two.
  function after(): string {
    if (isRemarked && random.chance(0.4)) return `${random.of([" ", ""])}${random.of(remarks)}${random.of(["\n", "\n\n", " ", " ", ""])}`;
    if (layout === "minified") return "";
    return isRemarked && random.chance(0.1) ? " " : random.of(["\n", "\n\n"]);
  }

  function lightSelectors(): string {
    return random.of([":root", ":root", ":root", ":root", ":root, .card", ".card,:root", ":root,html", ":root /* r */", ':root, [data-bs-theme="dark"]', ":root, html:root", ':root, :root[data-bs-theme="dark"]']);
  }

  function modesRule(modes: string): string {
    return `:root {${lineEnd}${indent}--educates-color-modes: ${modes};${random.chance(0.5) ? body(0).trimStart() : lineEnd}}`;
  }

  function otherBlock(): string {
    const selector = () => random.of([".card", ".card, .panel", ".card, /* both */\n.panel", "body", '[title="}{"]', ".a\\{b", ':root [data-bs-theme="dark"]', '[data-bs-theme="dark"] .card']);
    return random.of([
      () => rule(selector(), 0),
      () => rule(selector(), 0),
      () => rule(random.of(["html", "html:root", '[data-bs-theme="light"]']), 0),
      () => `@media print {${lineEnd}${rule(random.of([":root", selector()]), 1)}${lineEnd}}`,
      () => `@layer a {${lineEnd}${rule(random.of([":root", selector()]), 1)}${lineEnd}}`,
      () => '@font-face { font-family: "A"; src: url(a.woff2) }',
      () => "@keyframes k { from { color: red } to { color: blue } }",
    ])();
  }

  function rule(selector: string, depth: number): string {
    const pad = indent.repeat(depth);
    return `${pad}${selector}${random.of([" ", "", "\n"])}{${body(depth)}${pad}}`;
  }

  function body(depth: number): string {
    const pad = indent.repeat(depth + 1);
    let css = layout === "one line" ? " " : lineEnd;
    for (let count = random.below(6); count > 0; count -= 1) {
      if (isRemarked && random.chance(0.12)) css += pad + random.of(remarks) + lineEnd;
      const isLast = count === 1;
      css += pad + (random.chance(0.65) ? declaration(random.of(names)) : random.of(others));
      if (!isLast || random.chance(0.8)) css += ";";
      if (isRemarked && random.chance(0.25)) css += ` ${random.of(remarks)}`;
      if (layout !== "lines" || isLast || !random.chance(0.08)) css += layout === "one line" ? " " : lineEnd;
    }
    return css;
  }

  function declaration(name: string): string {
    const inside = () => (isRemarked && random.chance(0.05) ? random.of(remarks) : "");
    const value = name in tokens ? random.of(values[tokens[name].holds]) : random.of(Object.values(channelsOf));
    const important = random.chance(0.08) ? random.of([" !important", "!important", " ! important", " !IMPORTANT"]) : "";
    return `${name}${inside()}:${layout === "minified" ? "" : random.of([" ", " ", "", "\n    "])}${inside()}${value}${inside()}${important}`;
  }
}

function repeated<T>(count: number, make: () => T): T[] {
  return Array.from({ length: count }, make);
}
