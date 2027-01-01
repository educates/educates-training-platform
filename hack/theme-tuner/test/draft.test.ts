import assert from "node:assert/strict";
import { access, readdir, readFile, stat } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { contrast, oklch } from "./colors.ts";
import { checkout, temporaryCheckout, temporaryDirectory, themeTuner } from "./command-line.ts";
import { startFakeGoogleFonts } from "./fake-google-fonts.ts";

// The files the workshop themes page lists for a Theme.
const themeFiles = [
  "training-portal.css",
  "training-portal.html",
  "training-portal.js",
  "workshop-dashboard.css",
  "workshop-dashboard.html",
  "workshop-dashboard.js",
  "workshop-finished.html",
  "workshop-instructions.css",
  "workshop-instructions.html",
  "workshop-instructions.js",
  "workshop-started.html",
];
const stylesheets = themeFiles.filter((name) => name.endsWith(".css"));

type Values = Record<string, string>;

// The values a stylesheet gives on :root and for dark mode.
function valuesIn(stylesheet: string): { light: Values; dark: Values } {
  const block = (selector: string): Values => {
    const start = stylesheet.indexOf(`${selector} {`);
    assert.notEqual(start, -1, `no ${selector} in ${stylesheet}`);
    const body = stylesheet.slice(stylesheet.indexOf("{", start) + 1, stylesheet.indexOf("}", start));
    return Object.fromEntries([...body.matchAll(/(--[\w-]+): ([^;]+);/g)].map(([, name, value]) => [name, value]));
  };
  return { light: block(":root"), dark: block('[data-bs-theme="dark"]') };
}

// Drafts a Theme into a directory which doesn't exist yet, and returns its path.
async function drafted(t: TestContext, ...options: string[]): Promise<string> {
  const directory = join(await temporaryDirectory(t, {}), "theme");
  const run = await themeTuner("draft", ...options, directory);
  assert.equal(run.stderr, "");
  assert.equal(run.code, 0);
  return directory;
}

test("a brand colour alone gives a whole Theme for light and dark, which passes the check", async (t) => {
  const directory = await drafted(t, "--brand-color", "#0f766e");
  assert.deepEqual((await readdir(directory)).sort(), themeFiles);
  for (const name of themeFiles.filter((name) => !name.endsWith(".css"))) {
    assert.equal((await stat(join(directory, name))).size, 0, name);
  }
  for (const name of stylesheets) {
    const { light } = valuesIn(await readFile(join(directory, name), "utf8"));
    assert.equal(light["--educates-color-modes"], "light dark", name);
    assert.equal(light["--educates-color-accent"], "#0f766e", name);
  }
  const check = await themeTuner("check", "--json", directory);
  assert.deepEqual(JSON.parse(check.stdout).mistakes, []);
  assert.equal(check.code, 0);
});

// The values which a Theme drafted with these options gives the tokens, in each
// mode.
async function draftedValues(t: TestContext, ...options: string[]): Promise<{ light: Values; dark: Values }> {
  return valuesIn(await readFile(join(await drafted(t, ...options), "workshop-dashboard.css"), "utf8"));
}

// Educates' own dark text.
const ink = "#1c1c1c";

for (const { color, text, reads } of [
  { color: "#0f766e", text: "#ffffff", reads: "white" },
  { color: "#1a1f36", text: "#ffffff", reads: "white" },
  { color: "#f97316", text: ink, reads: "dark" },
  { color: "#ffff00", text: ink, reads: "dark" },
]) {
  test(`a brand colour of ${color} is kept as it is in light mode, since ${reads} text reads well on it`, async (t) => {
    const { light } = await draftedValues(t, "--brand-color", color);
    assert.equal(light["--educates-color-accent"], color);
    assert.equal(light["--educates-color-on-accent"], text);
  });
}

// The backgrounds of Educates' pages and of its warnings and dangers, in each
// mode. A note's is the page's with a fifth of the accent in it.
const backgrounds = {
  light: { page: "#ffffff", panel: "#f8f9fa", warning: "#fffae5", danger: "#fde3e3" },
  dark: { page: "#0d1117", panel: "#1c1c1c", warning: "#2a2111", danger: "#2c1416" },
};
const modes = ["light", "dark"] as const;

// The accents are those another implementation of OKLCH gives.
for (const { color, accent, text } of [
  { color: "#777777", accent: "#767676", text: "#ffffff" },
  { color: "#808080", accent: "#848484", text: ink },
  { color: "#7a7f87", accent: "#7e848c", text: ink },
]) {
  test(`a brand colour of ${color} moves to ${accent} in light mode, only as far as its text needs`, async (t) => {
    const { light } = await draftedValues(t, "--brand-color", color);
    assert.equal(light["--educates-color-on-accent"], text);
    assert.equal(light["--educates-color-accent"], accent);
    assert.ok(contrast(accent, text) >= 4.5);
  });
}

test("a brand colour which has to move keeps its hue", async (t) => {
  const { light } = await draftedValues(t, "--brand-color", "#ff0000");
  const [given, used] = ["#ff0000", light["--educates-color-accent"]].map(oklch);
  assert.ok(contrast(light["--educates-color-accent"], light["--educates-color-on-accent"]) >= 4.5);
  assert.ok(contrast(light["--educates-color-accent"], light["--educates-color-on-accent"]) < 4.6);
  assert.ok(Math.abs(used.hue - given.hue) < 1, `${used.hue} against ${given.hue}`);
  assert.ok(used.lightness > given.lightness);
  assert.ok(used.chroma <= given.chroma);
});

test("in dark mode a brand colour is kept where it stands out from the pages", async (t) => {
  const { dark } = await draftedValues(t, "--brand-color", "#0f766e");
  assert.equal(dark["--educates-color-accent"], "#0f766e");
  assert.equal(dark["--educates-color-on-accent"], "#ffffff");
});

test("in dark mode a dark brand colour lightens until it stands out from the pages at 3:1", async (t) => {
  const { light, dark } = await draftedValues(t, "--brand-color", "#1a1f36");
  assert.equal(light["--educates-color-accent"], "#1a1f36");
  assert.equal(dark["--educates-color-accent"], "#5f6681");
  assert.equal(dark["--educates-color-on-accent"], "#ffffff");
  for (const background of [backgrounds.dark.page, backgrounds.dark.panel]) {
    assert.ok(contrast("#5f6681", background) >= 3);
  }
  assert.ok(contrast("#5f6681", backgrounds.dark.panel) < 3.1);
});

test("in dark mode a brand colour no text reads well on lightens, and takes dark text", async (t) => {
  const { dark } = await draftedValues(t, "--brand-color", "#777777");
  assert.equal(dark["--educates-color-accent"], "#848484");
  assert.equal(dark["--educates-color-on-accent"], ink);
});

for (const { color, light, dark } of [
  { color: "#1a1f36", light: "#1a1f36", dark: "#8088a4" },
  { color: "#7a7f87", light: "#636870", dark: "#888f97" },
  { color: "#ffffff", light: "#696969", dark: "#ffffff" },
]) {
  test(`links in a brand colour of ${color} are ${light} in light mode and ${dark} in dark mode`, async (t) => {
    const values = await draftedValues(t, "--brand-color", color);
    assert.equal(values.light["--educates-color-accent-strong"], light);
    assert.equal(values.dark["--educates-color-accent-strong"], dark);
  });
}

// `share` of a colour mixed into another in sRGB, as "#rrggbb".
function mixed(color: string, share: number, into: string): string {
  const channel = (start: number) => {
    const [top, under] = [color, into].map((hex) => parseInt(hex.slice(start, start + 2), 16));
    return Math.round(top * share + under * (1 - share)).toString(16).padStart(2, "0");
  };
  return `#${channel(1)}${channel(3)}${channel(5)}`;
}

// Educates' own text of a note, which mixes the accent into the page's text.
const noteInk = "--educates-admonition-note-ink";
const ownNoteInk = "color-mix(in srgb, var(--educates-color-accent) 60%, var(--educates-color-ink))";

// The colours are those another implementation of OKLCH gives.
for (const { color, note } of [
  { color: "#facc15", note: "#866e00" },
  { color: "#00ffff", note: "#007e7f" },
  { color: "#ffffff", note: "#767676" },
]) {
  test(`the text of a note is ${note} in light mode for a brand colour of ${color}, only as far as it has to move`, async (t) => {
    const { light, dark } = await draftedValues(t, "--brand-color", color);
    assert.equal(light[noteInk], note);
    const reads = contrast(note, mixed(color, 0.2, backgrounds.light.page));
    assert.ok(reads >= 4.5 && reads < 4.55, `${reads}`);
    // Educates' own reads well in dark mode, and without it dark mode would
    // have the light one.
    assert.equal(dark[noteInk], ownNoteInk);
  });
}

for (const color of ["#0f766e", "#1a1f36", "#f97316"]) {
  test(`the text of a note is left to Educates for a brand colour of ${color}, with which it reads well`, async (t) => {
    const values = await draftedValues(t, "--brand-color", color);
    for (const mode of modes) assert.equal(values[mode][noteInk], undefined, mode);
  });
}

test("the text of a note is set for both modes when Educates' own is hard to read in dark mode alone", async (t) => {
  const darkText = (css: string) => css.replace("--educates-color-ink: #f5f5f5", "--educates-color-ink: #444444");
  const other = await temporaryCheckout(t, { instructions: darkText });
  const { light, dark } = await draftedValues(t, "--brand-color", "#0f766e", "--checkout", other);
  assert.equal(light[noteInk], ownNoteInk);
  const own = mixed(dark["--educates-color-accent"], 0.6, "#444444");
  const [mix, used] = [own, dark[noteInk]].map(oklch);
  const background = mixed(dark["--educates-color-accent"], 0.2, backgrounds.dark.page);
  assert.ok(contrast(own, background) < 4.5);
  assert.ok(contrast(dark[noteInk], background) >= 4.48 && contrast(dark[noteInk], background) < 4.6);
  assert.ok(used.lightness > mix.lightness);
  assert.ok(Math.abs(used.hue - mix.hue) < 2, `${used.hue} against ${mix.hue}`);
});

// Light, dark, bright and neutral.
const brandColors = [
  "#0f766e", "#1a1f36", "#6b46c1", "#a0522d", "#f97316", "#facc15", "#ffff00", "#00ffff", "#00ff00", "#ff0000",
  "#ff00ff", "#0000ff", "#e11d48", "#fce7f3", "#ffffff", "#c0c0c0", "#808080", "#777777", "#333333", "#000000",
];

for (const color of brandColors) {
  test(`the text of a Theme drafted from ${color} reads well in both modes`, async (t) => {
    const values = await draftedValues(t, "--brand-color", color);
    for (const mode of modes) {
      const accent = values[mode]["--educates-color-accent"];
      const links = values[mode]["--educates-color-accent-strong"];
      assert.ok(contrast(values[mode]["--educates-color-on-accent"], accent) >= 4.5, `text on ${accent}, ${mode}`);
      const { page, panel, warning, danger } = backgrounds[mode];
      for (const background of [page, panel, warning, danger, mixed(accent, 0.2, page)]) {
        // The mix is rounded to a whole number for each channel here.
        assert.ok(contrast(links, background) >= 4.48, `${links} on ${background}, ${mode}`);
      }
    }
    for (const background of [backgrounds.dark.page, backgrounds.dark.panel]) {
      assert.ok(contrast(values.dark["--educates-color-accent"], background) >= 3, `the accent on ${background}`);
    }
  });
}

test("the accent and the strong accent have their Bootstrap triplets beside them, in both modes", async (t) => {
  const { light, dark } = await draftedValues(t, "--brand-color", "#1a1f36");
  assert.equal(light["--bs-primary-rgb"], "26, 31, 54");
  assert.equal(light["--bs-link-color-rgb"], "26, 31, 54");
  assert.equal(dark["--bs-primary-rgb"], "95, 102, 129");
  assert.equal(dark["--bs-link-color-rgb"], "128, 136, 164");
});

// Educates' own dark header, which mixes the accent into the page.
const ownDarkHeader = "color-mix(in srgb, var(--educates-color-accent) 35%, var(--educates-color-background))";

test("a header colour which takes white text is kept in both modes", async (t) => {
  const { light, dark } = await draftedValues(t, "--brand-color", "#f97316", "--header-color", "#2e1065");
  for (const values of [light, dark]) {
    assert.equal(values["--educates-color-header"], "#2e1065");
    assert.equal(values["--educates-color-on-header"], "#ffffff");
  }
});

test("a header colour which needs dark text gives way to Educates' own header in dark mode", async (t) => {
  const { light, dark } = await draftedValues(t, "--brand-color", "#0f766e", "--header-color", "#facc15");
  assert.equal(light["--educates-color-header"], "#facc15");
  assert.equal(light["--educates-color-on-header"], ink);
  assert.equal(dark["--educates-color-header"], ownDarkHeader);
  assert.equal(dark["--educates-color-on-header"], "#ffffff");
});

test("a header colour no text reads well on moves only as far as its text needs", async (t) => {
  const { light, dark } = await draftedValues(t, "--brand-color", "#0f766e", "--header-color", "#777777");
  for (const values of [light, dark]) {
    assert.equal(values["--educates-color-header"], "#767676");
    assert.equal(values["--educates-color-on-header"], "#ffffff");
  }
});

for (const { color, text } of [{ color: "#0f766e", text: "#ffffff" }, { color: "#facc15", text: ink }]) {
  test(`without a header colour, the header follows an accent of ${color} as Educates' own does`, async (t) => {
    const { light, dark } = await draftedValues(t, "--brand-color", color);
    assert.equal(light["--educates-color-header"], "var(--educates-color-accent)");
    assert.equal(light["--educates-color-on-header"], text);
    assert.equal(dark["--educates-color-header"], ownDarkHeader);
    assert.equal(dark["--educates-color-on-header"], "#ffffff");
  });
}

// The terminal tokens among some values.
function terminal(values: Values): Values {
  return Object.fromEntries(Object.entries(values).filter(([name]) => name.startsWith("--educates-terminal-")));
}

test("the terminals wear the palettes of Educates' default Theme in both modes", async (t) => {
  const values = await draftedValues(t, "--brand-color", "#0f766e");
  const path = "installer/charts/educates-training-platform/charts/session-manager/files/default-website-theme";
  const defaultTheme = valuesIn(await readFile(join(checkout, path, "workshop-dashboard.css"), "utf8"));
  assert.equal(Object.keys(terminal(defaultTheme.light)).length, 21);
  for (const mode of modes) assert.deepEqual(terminal(values[mode]), terminal(defaultTheme[mode]));
});

test("the terminals' palettes are read from the checkout given", async (t) => {
  const other = await temporaryCheckout(t, {
    defaultTheme: (css) => css.replace("-red: #cf222e", "-red: #a1260d").replace("-red: #e66b62", "-red: #f48771"),
  });
  const { light, dark } = await draftedValues(t, "--brand-color", "#0f766e", "--checkout", other);
  assert.equal(light["--educates-terminal-red"], "#a1260d");
  assert.equal(dark["--educates-terminal-red"], "#f48771");
});

test("colours are measured against the backgrounds of the checkout given", async (t) => {
  const lighterPanels = (css: string) => css.replace("--educates-color-surface: #1c1c1c", "--educates-color-surface: #333333");
  const other = await temporaryCheckout(t, { instructions: lighterPanels });
  const { dark } = await draftedValues(t, "--brand-color", "#1a1f36", "--checkout", other);
  assert.ok(contrast(dark["--educates-color-accent"], "#333333") >= 3, dark["--educates-color-accent"]);
});

test("only the dashboard's stylesheet has the terminals' colours, and the three agree on the rest", async (t) => {
  const directory = await drafted(t, "--brand-color", "#0f766e", "--header-color", "#facc15");
  const sheets = await Promise.all(
    stylesheets.map(async (name) => valuesIn(await readFile(join(directory, name), "utf8"))),
  );
  const [portal, dashboard, instructions] = sheets;
  assert.deepEqual(portal, instructions);
  for (const mode of modes) {
    assert.deepEqual({ ...portal[mode], ...terminal(dashboard[mode]) }, dashboard[mode]);
  }
});

test("where they read well, a Theme sets none of the tokens which Educates mixes from the ones it sets", async (t) => {
  const values = await draftedValues(t, "--brand-color", "#0f766e", "--header-color", "#facc15");
  for (const mode of modes) {
    const names = Object.keys(values[mode]).filter((name) => !name.startsWith("--educates-terminal-"));
    assert.deepEqual(names, [
      ...(mode === "light" ? ["--educates-color-modes"] : []),
      "--educates-color-accent",
      "--bs-primary-rgb",
      "--educates-color-accent-strong",
      "--bs-link-color-rgb",
      "--educates-color-on-accent",
      "--educates-color-header",
      "--educates-color-on-header",
    ]);
  }
});

// Header colours beside those brand colours, or none.
const headerColors = [undefined, "#ffffff", "#facc15", "#777777", "#2e1065"];

for (const [index, color] of brandColors.entries()) {
  const header = headerColors[index % headerColors.length];
  test(`a Theme drafted from ${color}, with ${header ?? "no"} header colour, passes the check`, async (t) => {
    const options = header === undefined ? [] : ["--header-color", header];
    const run = await themeTuner("check", "--json", await drafted(t, "--brand-color", color, ...options));
    assert.equal(run.code, 0);
    const { mistakes, warnings } = JSON.parse(run.stdout);
    assert.deepEqual(mistakes, []);
    // Nothing is said of the text whose colour the draft sets.
    const texts: string[] = warnings.map(({ text }: { text: string }) => text);
    for (const text of ["on-accent", "on-header", "accent-strong"]) {
      assert.ok(!texts.includes(`--educates-color-${text}`), run.stdout);
    }
    // Nor of the text of a note, whether the draft sets it or Educates does.
    assert.ok(!texts.includes(noteInk), run.stdout);
  });
}

test("the same values give the same files", async (t) => {
  // The draft leaves the text of a note to Educates for the first, and sets it
  // for the second.
  for (const color of ["#e11d48", "#facc15"]) {
    const options = ["--brand-color", color, "--header-color", "#777777"];
    const [first, second] = [await drafted(t, ...options), await drafted(t, ...options)];
    for (const name of themeFiles) {
      assert.deepEqual(await readFile(join(first, name)), await readFile(join(second, name)), name);
    }
  }
});

test("an empty directory takes a draft", async (t) => {
  const directory = await temporaryDirectory(t, {});
  const run = await themeTuner("draft", "--brand-color", "#0f766e", directory);
  assert.equal(run.code, 0, run.stderr);
  assert.deepEqual((await readdir(directory)).sort(), themeFiles);
});

for (const held of ["workshop-dashboard.css", ".notes", "drafts/first.css"]) {
  test(`a directory holding ${held} is refused and left as it was`, async (t) => {
    const directory = await temporaryDirectory(t, { [held]: "kept" });
    const run = await themeTuner("draft", "--brand-color", "#0f766e", directory);
    assert.equal(run.code, 1);
    assert.equal(run.stdout, "");
    assert.ok(run.stderr.includes(`${directory} already holds ${held.split("/")[0]}`), run.stderr);
    assert.deepEqual(await readdir(directory), [held.split("/")[0]]);
    assert.equal(await readFile(join(directory, held), "utf8"), "kept");
  });
}

test("a file in the place of the directory is refused, and left as it was", async (t) => {
  const file = join(await temporaryDirectory(t, { theme: "kept" }), "theme");
  const run = await themeTuner("draft", "--brand-color", "#0f766e", file);
  assert.equal(run.code, 2);
  assert.match(run.stderr, /theme is not a directory/);
  assert.equal(await readFile(file, "utf8"), "kept");
});

test("a directory is made with those it is in", async (t) => {
  const directory = join(await temporaryDirectory(t, {}), "example", "theme");
  const run = await themeTuner("draft", "--brand-color", "#0f766e", directory);
  assert.equal(run.code, 0, run.stderr);
  assert.deepEqual((await readdir(directory)).sort(), themeFiles);
});

// Educates' own fonts, which a brand's falls back to.
const ownFonts =
  'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", "Noto Sans", "Liberation Sans", Arial, ' +
  'sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji"';

test("the fonts and the corner radii given are set, in all three stylesheets", async (t) => {
  const directory = await drafted(
    t,
    ...["--brand-color", "#0f766e", "--font", "Open Sans", "--heading-font", "Source Serif 4"],
    ...["--card-radius", "12px", "--control-radius", "0.5rem"],
  );
  for (const name of stylesheets) {
    const { light, dark } = valuesIn(await readFile(join(directory, name), "utf8"));
    assert.equal(light["--educates-font-sans"], `"Open Sans", ${ownFonts}`);
    assert.equal(light["--educates-font-heading"], '"Source Serif 4", var(--educates-font-sans)');
    assert.equal(light["--educates-radius-card"], "12px");
    assert.equal(light["--educates-radius-control"], "0.5rem");
    // Neither changes in dark mode.
    assert.deepEqual(Object.keys(dark).filter((token) => /-(?:font|radius)-/.test(token) && !/terminal/.test(token)), []);
  }
  const check = await themeTuner("check", directory);
  assert.match(check.stdout, /^No mistakes found/m);
});

test("the font a draft names can be added to it, and it still passes the check", async (t) => {
  const fake = await startFakeGoogleFonts([{ name: "Open Sans", folder: "ofl", weightAxis: [300, 800] }]);
  t.after(() => fake.stop());
  const directory = await drafted(t, "--brand-color", "#0f766e", "--font", "Open Sans");
  const font = await themeTuner("font", ...fake.options, "Open Sans", directory);
  assert.equal(font.code, 0, font.stderr);
  const check = await themeTuner("check", directory);
  assert.match(check.stdout, /^No mistakes found/m);
});

test("the fonts and the corner radii left out are left to Educates", async (t) => {
  const { light } = await draftedValues(t, "--brand-color", "#0f766e", "--font", "Open Sans", "--card-radius", "4px");
  assert.equal(light["--educates-font-heading"], undefined);
  assert.equal(light["--educates-radius-control"], undefined);
});

test("square corners are given a unit, which the lengths Educates works out from them need", async (t) => {
  const { light } = await draftedValues(t, "--brand-color", "#0f766e", "--card-radius", "0", "--control-radius", "0");
  assert.equal(light["--educates-radius-card"], "0px");
  assert.equal(light["--educates-radius-control"], "0px");
});

for (const [written, color] of [["#0F766E", "#0f766e"], ["#FC0", "#ffcc00"], ["teal", "#008080"], ["rgb(15 118 110)", "#0f766e"]]) {
  test(`a colour can be written as ${written}`, async (t) => {
    const { light } = await draftedValues(t, "--brand-color", written);
    assert.equal(light["--educates-color-accent"], color);
  });
}

// Runs `draft` where it has to fail, sees that it makes no directory, and
// returns what it says.
async function refused(t: TestContext, code: number, ...options: string[]): Promise<string> {
  const directory = join(await temporaryDirectory(t, {}), "theme");
  const run = await themeTuner("draft", ...options, directory);
  assert.equal(run.code, code, run.stderr);
  assert.equal(run.stdout, "");
  await assert.rejects(access(directory));
  return run.stderr;
}

for (const [option, value, needs] of [
  ["--brand-color", "0f766e", "an opaque colour"],
  ["--brand-color", "#0f766e80", "an opaque colour"],
  ["--header-color", "bleu", "an opaque colour"],
  ["--font", "Open Sans, sans-serif", "the name of one font family"],
  ["--font", "sans-serif", "the name of one font family"],
  ["--heading-font", 'Lora"; }', "the name of one font family"],
  ["--card-radius", "12", "a length"],
  ["--card-radius", "4px 8px", "a length"],
  ["--control-radius", "-2px", "a length"],
]) {
  test(`${option} ${value} is refused, with what it needs`, async (t) => {
    const brand = option === "--brand-color" ? [] : ["--brand-color", "#0f766e"];
    const stderr = await refused(t, 2, ...brand, `${option}=${value}`);
    assert.ok(stderr.startsWith(`theme-tuner draft: ${option} is "${value.replaceAll('"', '\\"')}", and has to be ${needs}`), stderr);
  });
}

test("a draft without a brand colour is misuse", async (t) => {
  assert.match(await refused(t, 2, "--header-color", "#0f766e"), /--brand-color/);
});

test("without a directory, or with two, it prints the usage and exits 2", async () => {
  for (const directories of [[], ["one", "two"]]) {
    const run = await themeTuner("draft", "--brand-color", "#0f766e", ...directories);
    assert.equal(run.code, 2);
    assert.match(run.stderr, /^Usage: theme-tuner\.ts draft/m);
  }
});

// Writes a file of a brand's values, and returns its path.
async function brandFile(t: TestContext, text: string): Promise<string> {
  return join(await temporaryDirectory(t, { "brand.json": text }), "brand.json");
}

test("the values can come from a file, with comments which say why they were chosen", async (t) => {
  const file = await brandFile(
    t,
    `// Read from https://www.example.com/ on 1 March.
{
  "brandColor": "#0f766e", // The "Sign up" buttons, not the links.
  "headerColor": "#1a1f36",
  /* The site's own font isn't openly licensed,
     and this is the closest which is. */
  "font": "Open Sans",
  "headingFont": "Source Serif 4",
  "cardRadius": "12px",
  "controlRadius": "6px",
}
`,
  );
  const { light } = await draftedValues(t, "--from", file);
  assert.equal(light["--educates-color-accent"], "#0f766e");
  assert.equal(light["--educates-color-header"], "#1a1f36");
  assert.equal(light["--educates-font-sans"], `"Open Sans", ${ownFonts}`);
  assert.equal(light["--educates-font-heading"], '"Source Serif 4", var(--educates-font-sans)');
  assert.equal(light["--educates-radius-card"], "12px");
  assert.equal(light["--educates-radius-control"], "6px");
});

test("an option wins over the value the file has", async (t) => {
  const file = await brandFile(t, '{ "brandColor": "#0f766e", "headerColor": "#1a1f36" }');
  const { light } = await draftedValues(t, "--from", file, "--brand-color", "#a0522d");
  assert.equal(light["--educates-color-accent"], "#a0522d");
  assert.equal(light["--educates-color-header"], "#1a1f36");
});

test("the brand colour can be given by an option alone, beside a file without it", async (t) => {
  const file = await brandFile(t, '{ "cardRadius": "4px" }');
  const { light } = await draftedValues(t, "--from", file, "--brand-color", "#a0522d");
  assert.equal(light["--educates-color-accent"], "#a0522d");
  assert.equal(light["--educates-radius-card"], "4px");
});

test("each unknown key and wrong value of the file is named with its line", async (t) => {
  const file = await brandFile(
    t,
    `{
  // The accent of the site.
  "brandColour": "#0f766e",
  "headerColor": "bleu",
  "cardRadius": 12
}
`,
  );
  const stderr = await refused(t, 1, "--from", file);
  assert.deepEqual(stderr.split("\n").slice(0, 4), [
    `theme-tuner draft: ${file}:3: brandColour isn't one of a brand's keys, which are brandColor, headerColor, font, ` +
      "headingFont, cardRadius and controlRadius",
    `${file}:4: headerColor is "bleu", and has to be an opaque colour, such as "#0f766e"`,
    `${file}:5: cardRadius is 12, and has to be a length, such as "6px" or "0.5rem"`,
    "",
  ]);
});

test("a file without the brand colour is refused, naming it", async (t) => {
  assert.match(await refused(t, 2, "--from", await brandFile(t, "{}")), /--brand-color.*brandColor in the file/);
});

test("a file which isn't JSON is refused with the line it goes wrong on", async (t) => {
  const file = await brandFile(t, '{\n  // Teal.\n  "brandColor": "#0f766e"\n  "font": "Lora"\n}\n');
  const stderr = await refused(t, 1, "--from", file);
  assert.ok(stderr.startsWith(`theme-tuner draft: ${file} isn't valid JSON: `), stderr);
  assert.match(stderr, /line 4/);
});

for (const text of ["[]", '"#0f766e"', "null"]) {
  test(`a file which holds ${text} is refused`, async (t) => {
    const file = await brandFile(t, text);
    assert.match(await refused(t, 1, "--from", file), /brand\.json has to hold an object/);
  });
}

test("a file which doesn't exist is misuse", async (t) => {
  assert.match(await refused(t, 2, "--from", "/nowhere/brand.json"), /there is no file \/nowhere\/brand\.json/);
});

test("it says which colours it used, and which of those given it had to move", async (t) => {
  const directory = join(await temporaryDirectory(t, {}), "theme");
  const run = await themeTuner("draft", "--brand-color", "#777777", "--header-color", "#facc15", directory);
  assert.equal(
    run.stdout,
    `Wrote a Theme with light and dark modes to ${directory}.
Accent in light mode: #767676, moved from #777777 so that it reads well
Accent in dark mode: #848484, moved from #777777 so that it reads well
Links in light mode: #656565, moved from #777777 so that it reads well
Links in dark mode: #8e8e8e, moved from #777777 so that it reads well
Header in light mode: #facc15, as given
Header in dark mode: Educates' own, since #facc15 needs dark text
`,
  );
});

test("it says that it moved the text of notes, in the mode where Educates' own is hard to read", async (t) => {
  const directory = join(await temporaryDirectory(t, {}), "theme");
  const run = await themeTuner("draft", "--brand-color", "#ffffff", directory);
  assert.equal(
    run.stdout,
    `Wrote a Theme with light and dark modes to ${directory}.
Accent in light mode: #ffffff, as given
Accent in dark mode: #ffffff, as given
Links in light mode: #696969, moved from #ffffff so that it reads well
Links in dark mode: #ffffff, as given
Text of notes in light mode: #767676, moved from Educates' own so that it reads well
`,
  );
});

test("without a header colour it says nothing of the header", async (t) => {
  const directory = join(await temporaryDirectory(t, {}), "theme");
  const run = await themeTuner("draft", "--brand-color", "#0f766e", directory);
  assert.match(run.stdout, /^Accent in dark mode: #0f766e, as given$/m);
  assert.doesNotMatch(run.stdout, /Header/);
});

test("--json gives the tokens drawn from the brand and the files written", async (t) => {
  const directory = join(await temporaryDirectory(t, {}), "theme");
  const run = await themeTuner("draft", "--json", "--brand-color", "#1a1f36", "--card-radius", "4px", directory);
  assert.equal(run.code, 0);
  const { tokens, written } = JSON.parse(run.stdout);
  assert.deepEqual(tokens, {
    light: {
      "--educates-color-accent": "#1a1f36",
      "--bs-primary-rgb": "26, 31, 54",
      "--educates-color-accent-strong": "#1a1f36",
      "--bs-link-color-rgb": "26, 31, 54",
      "--educates-color-on-accent": "#ffffff",
      "--educates-color-header": "var(--educates-color-accent)",
      "--educates-color-on-header": "#ffffff",
      "--educates-radius-card": "4px",
    },
    dark: {
      "--educates-color-accent": "#5f6681",
      "--bs-primary-rgb": "95, 102, 129",
      "--educates-color-accent-strong": "#8088a4",
      "--bs-link-color-rgb": "128, 136, 164",
      "--educates-color-on-accent": "#ffffff",
      "--educates-color-header": ownDarkHeader,
      "--educates-color-on-header": "#ffffff",
    },
  });
  assert.deepEqual(written.toSorted(), themeFiles);
});

test("a directory which isn't a checkout is misuse", async (t) => {
  const other = await temporaryDirectory(t, {});
  const stderr = await refused(t, 2, "--brand-color", "#0f766e", "--checkout", other);
  assert.match(stderr, /is not a checkout of Educates/);
});

test("--help prints the usage, which names each option", async () => {
  const run = await themeTuner("draft", "--help");
  assert.equal(run.code, 0);
  assert.match(run.stdout, /^Usage: theme-tuner\.ts draft \[options\] <directory>$/m);
  const options = ["brand-color", "header-color", "font", "heading-font", "card-radius", "control-radius"];
  for (const option of [...options, "from", "json", "checkout"]) assert.match(run.stdout, new RegExp(`^  --${option} `, "m"));
});
