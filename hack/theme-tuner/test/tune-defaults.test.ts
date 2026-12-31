import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { temporaryDirectory, themeTuner } from "./command-line.ts";
import {
  copiedCheckout,
  dashboard,
  instructions,
  openDefaults,
  portal,
  stylesheetsIn,
  themeDashboard,
  valueIn,
  withValue,
} from "./defaults.ts";
import type { Files } from "./saving.ts";
import type { Tuner } from "./tuner.ts";

interface Place {
  value: string;
  file: string;
  line: number;
}

interface Catalogue {
  opened: string;
  theme: string;
  tokens: ({ name: string } & Record<string, any>)[];
  pages: Record<string, {
    modes: string[];
    values: Record<string, Record<string, Place & { by: string; fromLight?: boolean }>>;
  }>;
}

const catalogueOf = async (tuner: Tuner): Promise<Catalogue> => JSON.parse((await tuner.ask("/api/tokens")).text);

async function open(t: TestContext, files: Files = {}) {
  const copy = await copiedCheckout(t, files);
  const tuner = await openDefaults(t, copy);
  return { copy, tuner, catalogue: await catalogueOf(tuner), css: await stylesheetsIn(copy) };
}

const token = (catalogue: Catalogue, name: string) => catalogue.tokens.find((token) => token.name === name)!;
const filesOf = (places: Place[]) => places.map(({ file }) => file);

test("without a Theme or --defaults it exits 2 and names both, and it takes one of them alone", async (t) => {
  const directory = await temporaryDirectory(t, {});
  for (const args of [[], ["--defaults", directory]]) {
    const run = await themeTuner("tune", ...args);
    assert.equal(run.code, 2, args.join(" "));
    assert.equal(run.stdout, "");
    assert.match(run.stderr, /theme-tuner tune: .*directory of a Theme.*--defaults/);
  }
});

test("it says that it is open on Educates' own files, and in which checkout", async (t) => {
  const copy = await copiedCheckout(t);
  const { stdout } = await (await openDefaults(t, copy)).stop();
  assert.match(stdout, /Educates' own defaults/);
  assert.ok(stdout.includes(copy), stdout);
});

test("every page offers both modes, and each value is Educates' own, with its place in the checkout", async (t) => {
  const { catalogue, css } = await open(t);
  assert.equal(catalogue.opened, "defaults");
  assert.doesNotMatch(catalogue.theme, /^\//, "it could be taken for the directory of a Theme");
  for (const [page, file] of [["dashboard", dashboard], ["instructions", instructions], ["portal", portal]]) {
    assert.deepEqual(catalogue.pages[page].modes, ["light", "dark"]);
    for (const mode of ["light", "dark"] as const) {
      const { line, ...place } = catalogue.pages[page].values[mode]["--educates-color-line"];
      const value = valueIn(css[file], "--educates-color-line", mode);
      assert.deepEqual(place, { value, file, by: "educates" });
      assert.ok(css[file].split("\n")[line - 1].includes(`--educates-color-line: ${value};`));
    }
  }
});

test("the terminals have the palettes of the default Theme in both modes", async (t) => {
  const { catalogue, css } = await open(t);
  for (const mode of ["light", "dark"] as const) {
    const { value, file } = catalogue.pages.dashboard.values[mode]["--educates-terminal-red"];
    assert.deepEqual([value, file], [valueIn(css[themeDashboard], "--educates-terminal-red", mode), themeDashboard]);
  }
});

test("each token names every stylesheet which declares it, and the pages which read it there", async (t) => {
  const { catalogue } = await open(t);
  for (const [name, pages, light, dark] of [
    ["--educates-color-line", "dashboard instructions portal", [dashboard, instructions, portal], [dashboard, instructions, portal]],
    ["--educates-code-background", "instructions", [instructions], [instructions]],
    ["--educates-page-background", "instructions", [instructions], []],
    ["--educates-terminal-red", "dashboard", [themeDashboard], [dashboard, themeDashboard]],
    ["--educates-terminal-font-size", "dashboard", [], []],
  ] as const) {
    const found = token(catalogue, name);
    assert.equal(found.pages.join(" "), pages, name);
    assert.deepEqual([filesOf(found.places.light), filesOf(found.places.dark)], [light, dark], name);
  }
});

test("a token with no dark value of its own keeps its light one in dark mode", async (t) => {
  const { catalogue } = await open(t);
  const { dark } = catalogue.pages.instructions.values;
  assert.equal(dark["--educates-page-background"].fromLight, true);
  assert.ok(!("fromLight" in dark["--educates-color-line"]));
});

test("stylesheets which give a token different values are listed, with what each has", async (t) => {
  const { copy, tuner, catalogue, css } = await open(t);
  assert.deepEqual(token(catalogue, "--educates-color-line").disagreement, {});
  assert.deepEqual(token(catalogue, "--educates-terminal-red").disagreement, {});
  await writeFile(join(copy, portal), withValue(css[portal], "--educates-color-line", "dark", "#123456"));
  await writeFile(join(copy, dashboard), withValue(css[dashboard], "--educates-terminal-red", "dark", "#654321"));
  const changed = await catalogueOf(tuner);
  const line = token(changed, "--educates-color-line").disagreement;
  assert.deepEqual(Object.keys(line), ["dark"]);
  assert.deepEqual(
    line.dark.map(({ stylesheet, value }: { stylesheet: string; value: string }) => [stylesheet, value]),
    [dashboard, instructions, portal].map((file) => [
      file,
      file === portal ? "#123456" : valueIn(css[file], "--educates-color-line", "dark"),
    ]),
  );
  const red = token(changed, "--educates-terminal-red").disagreement;
  assert.deepEqual(red.dark.map(({ stylesheet }: { stylesheet: string }) => stylesheet), [dashboard, themeDashboard]);
});

test("the previews wear the default Theme, with an empty file for each it has none of, as a session does", async (t) => {
  const { tuner, css } = await open(t);
  assert.equal((await tuner.ask("/static/theme/workshop-dashboard.css")).text, css[themeDashboard]);
  assert.equal((await tuner.ask("/static/styles/educates.css")).text, css[dashboard]);
  const missing = await tuner.ask("/static/theme/workshop-dashboard.js");
  assert.deepEqual([missing.status, missing.text], [200, ""]);
  assert.match(missing.headers["content-type"]!, /^text\/javascript/);
  assert.equal((await tuner.ask("/static/theme/logo.svg")).status, 404);
  assert.equal((await tuner.ask("/preview/dark/dashboard/")).status, 200);
});

const hover = ".btn-primary { --bs-btn-hover-bg }";
const linkHover = "--bs-link-hover-color";

test("the colour mixes in other rules are listed, with their value on each page and every place they are in", async (t) => {
  const { catalogue, css } = await open(t);
  const all = [dashboard, instructions, portal];
  for (const [name, light, dark] of [[hover, all, []], [linkHover, all, all]] as const) {
    const { kind, holds, pages, places } = token(catalogue, name);
    assert.deepEqual([kind, holds, pages], ["mix", "color", ["dashboard", "instructions", "portal"]], name);
    assert.deepEqual([filesOf(places.light), filesOf(places.dark)], [light, dark], name);
  }
  const { light, dark } = catalogue.pages.portal.values;
  const { value, line, file } = light[hover];
  assert.match(value, /^color-mix\(in srgb, var\(--educates-color-accent\)/);
  assert.equal(file, portal);
  assert.ok(css[portal].split("\n")[line - 1].includes(`--bs-btn-hover-bg: ${value};`));
  assert.deepEqual(dark[hover], { ...light[hover], fromLight: true });
  assert.ok(!("fromLight" in dark[linkHover]));
  const names = catalogue.tokens.filter(({ kind }) => kind === "mix").map(({ name }) => name);
  assert.equal(new Set(names).size, names.length);
  assert.ok(!names.includes(".btn-primary { --bs-btn-bg }"), "a plain reference to a token isn't a mix");
});

test("a mix has the value of its rule for dark mode, and one in a shadow is listed as no colour", async (t) => {
  const { css } = await open(t);
  const { catalogue } = await open(t, {
    [portal]: `${css[portal]}
[data-bs-theme="dark"] .btn-primary {
  --bs-btn-hover-bg: #123456;
}

.example {
  --example-shadow: 0 0 2px color-mix(in srgb, red 50%, blue);
}

@media print {
  .example {
    --example-ink: color-mix(in srgb, red 50%, blue);
  }
}
`,
  });
  assert.deepEqual(filesOf(token(catalogue, hover).places.dark), [portal]);
  assert.equal(catalogue.pages.portal.values.dark[hover].value, "#123456");
  assert.equal(catalogue.pages.dashboard.values.dark[hover].fromLight, true);
  assert.equal(token(catalogue, ".example { --example-shadow }").holds, "other");
  assert.equal(token(catalogue, ".example { --example-ink }"), undefined);
});
