import assert from "node:assert/strict";
import { readdir, readFile, symlink } from "node:fs/promises";
import { join } from "node:path";
import { after, before, test, type TestContext } from "node:test";
import { temporaryDirectory, themeTuner, type Run } from "./command-line.ts";
import { startFakeGoogleFonts, type FakeGoogleFonts } from "./fake-google-fonts.ts";

let fake: FakeGoogleFonts;

before(async () => {
  fake = await startFakeGoogleFonts([
    { name: "Inter", folder: "ofl", weightAxis: [100, 900], fileSize: 48_432 },
    { name: "Lato", folder: "ofl", weights: [100, 300, 400, 700, 900] },
    { name: "Narrow Range", folder: "ofl", weightAxis: [300, 500] },
    { name: "One Weight", folder: "ofl", weightAxis: [400, 400] },
    { name: "Ubuntu", folder: "ufl", weights: [300, 400, 500, 700] },
    { name: "Roboto Slab", folder: "apache", weightAxis: [100, 900] },
    { name: "Helvetica", weights: [400, 700] },
    { name: "Broken Sans", folder: "ofl", weights: [400, 700], failsAt: 700 },
    { name: "Portal Sans", folder: "ofl", weightAxis: [100, 900], servesPages: true },
    { name: "Bulky Sans", folder: "ofl", weightAxis: [100, 900], fileSize: 1024 * 1024 },
  ]);
});

after(() => fake.stop());

const pageStylesheets = ["training-portal.css", "workshop-dashboard.css", "workshop-instructions.css"];

const tokens = `:root {
  --educates-color-modes: light dark;
  --educates-color-accent: #a0522d;
}

[data-bs-theme="dark"] {
  --educates-color-accent: #d2875f;
}
`;

// A sound Theme.
const theme = Object.fromEntries(pageStylesheets.map((name) => [name, tokens]));

// Runs `font` against the fake services.
function font(directory: string, family: string, ...options: string[]): Promise<Run> {
  return themeTuner("font", ...fake.options, ...options, family, directory);
}

// The files in a directory, with their contents.
async function filesOf(directory: string): Promise<Record<string, Buffer>> {
  const names = (await readdir(directory)).sort();
  return Object.fromEntries(await Promise.all(names.map(async (name) => [name, await readFile(join(directory, name))])));
}

// Runs `font` where it has to fail, sees that it leaves the Theme as it was,
// and returns how it ended.
async function refused(directory: string, family: string, ...options: string[]): Promise<Run> {
  const before = await filesOf(directory);
  const run = await font(directory, family, ...options);
  assert.equal(run.code, 1, run.stdout);
  assert.deepEqual(await filesOf(directory), before);
  return run;
}

async function assertSound(directory: string, message?: string): Promise<void> {
  const run = await themeTuner("check", directory);
  assert.match(run.stdout + run.stderr, /^No mistakes found\b/m, message);
}

test("a Theme serves the font itself, from one variable file", async (t) => {
  const directory = await temporaryDirectory(t, theme);
  const run = await font(directory, "Inter");
  assert.equal(run.code, 0, run.stderr);

  const { "inter.woff2": file, "fonts.css": fonts, ...pages } = await filesOf(directory);
  assert.deepEqual(file, fake.fileAt("/s/inter/latin.woff2"));
  assert.equal(
    String(fonts),
    `@font-face {
  font-family: "Inter";
  src: url("inter.woff2") format("woff2");
  font-weight: 400 700;
  font-display: swap;
}
`,
  );
  for (const name of pageStylesheets) assert.equal(String(pages[name]), `@import url("fonts.css");\n\n${tokens}`);
  assert.deepEqual(Object.keys(pages), pageStylesheets);
  await assertSound(directory);
});

test("a static family has a file and a rule for each weight it holds of those the pages use", async (t) => {
  const directory = await temporaryDirectory(t, theme);
  const run = await font(directory, "Lato");
  assert.equal(run.code, 0, run.stderr);

  const files = await filesOf(directory);
  assert.deepEqual(Object.keys(files), ["fonts.css", "lato-400.woff2", "lato-700.woff2", ...pageStylesheets]);
  assert.deepEqual(files["lato-400.woff2"], fake.fileAt("/s/lato/latin-400.woff2"));
  assert.deepEqual(files["lato-700.woff2"], fake.fileAt("/s/lato/latin-700.woff2"));
  assert.equal(
    String(files["fonts.css"]),
    `@font-face {
  font-family: "Lato";
  src: url("lato-400.woff2") format("woff2");
  font-weight: 400;
  font-display: swap;
}

@font-face {
  font-family: "Lato";
  src: url("lato-700.woff2") format("woff2");
  font-weight: 700;
  font-display: swap;
}
`,
  );
  await assertSound(directory);
});

test("a variable family covers the pages' weights as far as it goes", async (t) => {
  for (const [family, file, weight] of [
    ["Narrow Range", "narrow-range.woff2", "400 500"],
    ["One Weight", "one-weight-400.woff2", "400"],
  ]) {
    const directory = await temporaryDirectory(t, theme);
    const run = await font(directory, family);
    assert.equal(run.code, 0, run.stderr);
    const files = await filesOf(directory);
    assert.deepEqual(Object.keys(files), ["fonts.css", file, ...pageStylesheets]);
    assert.match(String(files["fonts.css"]), new RegExp(`font-weight: ${weight};`));
  }
});

test("a family outside the catalogue is reported, and nothing is written", async (t) => {
  // The CSS2 API serves Helvetica, and has never heard of Fernhill Grotesk.
  for (const family of ["Helvetica", "Fernhill Grotesk"]) {
    const directory = await temporaryDirectory(t, theme);
    const run = await refused(directory, family);
    assert.equal(run.stdout, "");
    assert.ok(run.stderr.startsWith(`theme-tuner font: ${family} isn't in the Google Fonts catalogue`), run.stderr);

    const json = await refused(directory, family, "--json");
    assert.deepEqual(JSON.parse(json.stdout), { family, inCatalogue: false });
    assert.equal(json.stderr, "");
  }
});

test("the licence and the files written are named", async (t) => {
  for (const [family, licence, name] of [
    ["inter", "OFL", "Inter is openly licensed, under the SIL Open Font License 1.1."],
    ["ROBOTOSLAB", "APACHE2", "Roboto Slab is openly licensed, under the Apache License 2.0."],
    ["Ubuntu", "UFL", "Ubuntu is openly licensed, under the Ubuntu Font License 1.0."],
  ]) {
    const run = await font(await temporaryDirectory(t, theme), family);
    assert.equal(run.stdout.split("\n")[0], name);
    const json = await font(await temporaryDirectory(t, theme), family, "--json");
    assert.equal(JSON.parse(json.stdout).licence, licence);
  }
});

test("the output lists the fonts with their weights, and every file written", async (t) => {
  const directory = await temporaryDirectory(t, theme);
  const run = await font(directory, "Lato");
  assert.equal(
    run.stdout,
    `Lato is openly licensed, under the SIL Open Font License 1.1.
Wrote ${join(directory, "lato-400.woff2")}, weight 400
Wrote ${join(directory, "lato-700.woff2")}, weight 700
Wrote ${join(directory, "fonts.css")}
Wrote ${join(directory, "workshop-dashboard.css")}
Wrote ${join(directory, "workshop-instructions.css")}
Wrote ${join(directory, "training-portal.css")}
`,
  );
  const json = await font(await temporaryDirectory(t, theme), "Inter", "--json");
  assert.equal(json.code, 0);
  assert.deepEqual(JSON.parse(json.stdout), {
    family: "Inter",
    inCatalogue: true,
    licence: "OFL",
    fonts: [{ file: "inter.woff2", weight: "400 700", bytes: 48_432 }],
    written: ["inter.woff2", "fonts.css", "workshop-dashboard.css", "workshop-instructions.css", "training-portal.css"],
  });
});

test("running it again for the same family changes nothing", async (t) => {
  for (const family of ["Inter", "Lato"]) {
    const directory = await temporaryDirectory(t, theme);
    await font(directory, family);
    const before = await filesOf(directory);
    const run = await font(directory, family);
    assert.equal(run.code, 0, run.stderr);
    assert.deepEqual(await filesOf(directory), before);
    assert.equal(
      run.stdout,
      `${family} is openly licensed, under the SIL Open Font License 1.1.
The Theme already serves it, so nothing was written.
`,
    );
    const { fonts, written } = JSON.parse((await font(directory, family, "--json")).stdout);
    assert.deepEqual({ fonts, written }, { fonts: [], written: [] });
  }
});

test("another family is added beside the first", async (t) => {
  const directory = await temporaryDirectory(t, theme);
  await font(directory, "Inter");
  const before = await filesOf(directory);
  const run = await font(directory, "Roboto Slab", "--json");
  assert.equal(run.code, 0, run.stderr);
  assert.deepEqual(JSON.parse(run.stdout).written, ["roboto-slab.woff2", "fonts.css"]);

  const { "roboto-slab.woff2": added, "fonts.css": fonts, ...rest } = await filesOf(directory);
  assert.deepEqual(added, fake.fileAt("/s/robotoslab/latin.woff2"));
  assert.equal(
    String(fonts),
    `${before["fonts.css"]}
@font-face {
  font-family: "Roboto Slab";
  src: url("roboto-slab.woff2") format("woff2");
  font-weight: 400 700;
  font-display: swap;
}
`,
  );
  assert.deepEqual({ ...rest, "fonts.css": before["fonts.css"] }, before);
  await assertSound(directory);
});

const fontImport = '@import url("fonts.css");';

// Stylesheets a Theme can have, each with what it holds once the font is
// added: the import where web browsers obey it, and every other byte kept.
const stylesheets: Record<string, [before: string | undefined, after: string]> = {
  "left out": [undefined, `${fontImport}\n`],
  empty: ["", `${fontImport}\n`],
  "a rule alone, minified": [":root{--educates-radius-card:0}", `${fontImport}\n\n:root{--educates-radius-card:0}`],
  "a comment about the file": [
    "/* The Theme of workshops.example.com,\n * for its portal. */\n\n:root { --educates-radius-card: 0; }\n",
    `/* The Theme of workshops.example.com,\n * for its portal. */\n\n${fontImport}\n\n:root { --educates-radius-card: 0; }\n`,
  ],
  "a comment about the first rule": [
    "/* The cards. **/\n:root { --educates-radius-card: 0; }\n/* The end. */\n\n",
    `${fontImport}\n\n/* The cards. **/\n:root { --educates-radius-card: 0; }\n/* The end. */\n\n`,
  ],
  "a comment alone": ["/* Nothing yet. */", `/* Nothing yet. */\n${fontImport}\n`],
  "a comment which is never closed": ["/* Nothing yet.\n\n", `${fontImport}\n\n/* Nothing yet.\n\n`],
  "a @charset": [
    '@charset "utf-8";\n:root { --educates-radius-card: 0; }\n',
    `@charset "utf-8";\n${fontImport}\n\n:root { --educates-radius-card: 0; }\n`,
  ],
  "a @charset, minified": [
    '@charset "utf-8";:root{--educates-radius-card:0}',
    `@charset "utf-8";\n${fontImport}\n\n:root{--educates-radius-card:0}`,
  ],
  "a @charset and a comment about the file": [
    '@charset "utf-8";\n\n/* The portal. */\n\n.navbar { color: red; }\n',
    `@charset "utf-8";\n\n/* The portal. */\n\n${fontImport}\n\n.navbar { color: red; }\n`,
  ],
  "another import": [
    '@import "https://fonts.example.com/brand.css";\n\n.navbar { color: red; }\n',
    `${fontImport}\n@import "https://fonts.example.com/brand.css";\n\n.navbar { color: red; }\n`,
  ],
  "a @layer statement before an import": [
    '@layer base;\n@import "https://fonts.example.com/brand.css" layer(base);\n',
    `${fontImport}\n\n@layer base;\n@import "https://fonts.example.com/brand.css" layer(base);\n`,
  ],
  "a byte order mark": ["\uFEFF.navbar { color: red; }\n", `\uFEFF${fontImport}\n\n.navbar { color: red; }\n`],
  "carriage returns": [
    "/* The portal. */\r\n\r\n.navbar { color: red; }\r\n",
    `/* The portal. */\r\n\r\n${fontImport}\r\n\r\n.navbar { color: red; }\r\n`,
  ],
  "text beyond ASCII": [
    '/* À la française ☕ */\n\n.navbar::after { content: "→\u00a0"; }\n',
    `/* À la française ☕ */\n\n${fontImport}\n\n.navbar::after { content: "→\u00a0"; }\n`,
  ],
  "the font stylesheet's import already": [
    '@import "https://fonts.example.com/brand.css";\n@import \'./fonts.css\';\n',
    '@import "https://fonts.example.com/brand.css";\n@import \'./fonts.css\';\n',
  ],
  "an import of the font stylesheet for print alone": [
    '@import url("fonts.css") print;\n',
    `${fontImport}\n@import url("fonts.css") print;\n`,
  ],
};

for (const [name, [before, expected]] of Object.entries(stylesheets)) {
  test(`the import goes where web browsers obey it: ${name}`, async (t) => {
    const directory = await temporaryDirectory(t, {
      "workshop-dashboard.css": "",
      "workshop-instructions.css": "",
      ...(before === undefined ? {} : { "training-portal.css": before }),
      ...(before?.includes("fonts.css") ? { "fonts.css": "" } : {}),
    });
    await assertSound(directory, "before");
    const run = await font(directory, "Inter");
    assert.equal(run.code, 0, run.stderr);
    const after = await filesOf(directory);
    assert.equal(String(after["training-portal.css"]), expected);
    await assertSound(directory, "after");
    await font(directory, "Inter");
    assert.deepEqual(await filesOf(directory), after);
  });
}

test("an import web browsers ignore doesn't count", async (t) => {
  const css = `${tokens}@import "fonts.css";\n`;
  const directory = await temporaryDirectory(t, { ...theme, "fonts.css": "", "training-portal.css": css });
  await font(directory, "Inter");
  assert.equal(String((await filesOf(directory))["training-portal.css"]), `${fontImport}\n\n${css}`);
});

// The files each rule of fonts.css loads and its weights, in their order.
async function fontsOf(directory: string): Promise<string[]> {
  const css = await readFile(join(directory, "fonts.css"), "utf8");
  const rules = css.matchAll(/font-family: "(.*)";\n  src: url\("(.*)"\) format\("woff2"\);\n  font-weight: (.*);/g);
  return [...rules].map(([, family, file, weight]) => `${family} ${file} ${weight}`);
}

test("--weight asks for other weights, which are added beside those the Theme serves", async (t) => {
  const directory = await temporaryDirectory(t, theme);
  await font(directory, "Lato", "--weight", "700");
  assert.deepEqual(await fontsOf(directory), ["Lato lato-700.woff2 700"]);
  await font(directory, "Lato", "--weight", "900", "--weight", "300");
  const all = ["Lato lato-700.woff2 700", "Lato lato-300.woff2 300", "Lato lato-900.woff2 900"];
  assert.deepEqual(await fontsOf(directory), all);

  // A variable family keeps its one file, which covers the weights asked for
  // each time and those between them.
  await font(directory, "Inter", "--weight", "400", "--weight", "500");
  assert.deepEqual(await fontsOf(directory), [...all, "Inter inter.woff2 400 500"]);
  await font(directory, "Roboto Slab");
  await font(directory, "Inter", "--weight", "700", "--weight", "600");
  await font(directory, "Inter", "--weight", "500");
  assert.deepEqual(await fontsOf(directory), [
    ...all,
    "Inter inter.woff2 400 700",
    "Roboto Slab roboto-slab.woff2 400 700",
  ]);
  await assertSound(directory);
});

test("a font the author added to the font stylesheet is kept, and not downloaded again", async (t) => {
  const written = {
    "a range over the weights": "font-family: 'inter'; src: url(./my-inter.woff2); font-weight: 100 900;",
    "words for the weights": "src: url('my-inter.woff2'); font-family: Inter; font-weight: normal bold",
  };
  for (const [name, declarations] of Object.entries(written)) {
    const files = {
      ...Object.fromEntries(pageStylesheets.map((name) => [name, `${fontImport}\n${tokens}`])),
      "fonts.css": `@font-face { ${declarations} }\n`,
      "my-inter.woff2": "wOF2",
    };
    const directory = await temporaryDirectory(t, files);
    const before = await filesOf(directory);
    const run = await font(directory, "Inter");
    assert.equal(run.code, 0, run.stderr);
    assert.deepEqual(await filesOf(directory), before, name);
  }
});

test("what the font stylesheet holds stays, when nothing in it serves the font", async (t) => {
  const others = {
    "another family": '@font-face { font-family: "Inter Tight"; src: url("mine.woff2"); font-weight: 100 900; }',
    "its italics": '@font-face { font-family: "Inter"; font-style: italic; src: url("mine.woff2"); font-weight: 100 900; }',
    "one weight of it": '@font-face { font-family: "Inter"; src: url("mine.woff2"); }',
    "a file elsewhere":
      '/* mine.woff2 */ @font-face { font-family: Inter; src: url("https://example.com/mine.woff2"); font-weight: 1 999; }',
    "a weight which isn't one": '@font-face { font-family: Inter; src: url("mine.woff2"); font-weight: heavy; }',
    "a file which isn't there": '@font-face { font-family: Inter; src: url("gone.woff2"); font-weight: 400 700; }',
    "a last line without its end": ".mine { color: red }",
  };
  for (const [name, css] of Object.entries(others)) {
    const directory = await temporaryDirectory(t, { ...theme, "fonts.css": css, "mine.woff2": "wOF2" });
    const run = await font(directory, "Inter");
    assert.equal(run.code, 0, run.stderr);
    const [before, after] = String((await filesOf(directory))["fonts.css"]).split(/(?<=[^\n])\n\n(?=@font-face)/);
    assert.equal(before, css, name);
    assert.match(after, /^@font-face \{\n  font-family: "Inter";\n  src: url\("inter\.woff2"\)/);
  }
});

test("a download which fails is reported, and nothing is written", async (t) => {
  const stopped = await startFakeGoogleFonts([]);
  await stopped.stop();
  const [, noCatalogue, , noCss2Api] = stopped.options;
  const failures: [family: string, options: string[], message: RegExp][] = [
    // Its first file downloads and its second doesn't.
    ["Broken Sans", [], /\/s\/brokensans\/latin-700\.woff2 answered 503/],
    ["Portal Sans", [], /\/s\/portalsans\/latin\.woff2 isn't a WOFF2 font/],
    ["Lato", ["--weight", "500", "--weight", "600"], /Lato in none of the weights 500, 600/],
    ["Inter", ["--catalogue", noCatalogue], /catalogue\/ofl\/inter\/METADATA\.pb can't be read: .*ECONNREFUSED/],
    ["Inter", ["--catalogue", `${noCatalogue}/none`, "--css2-api", noCss2Api], /can't be read/],
    ["Inter", ["--css2-api", noCss2Api], /css2\?family=Inter:wght@400\.\.700 can't be read: .*ECONNREFUSED/],
  ];
  for (const [family, options, message] of failures) {
    const run = await refused(await temporaryDirectory(t, theme), family, "--json", ...options);
    assert.equal(run.stdout, "");
    assert.match(run.stderr, /^theme-tuner font: /);
    assert.match(run.stderr, message);
    assert.doesNotMatch(run.stderr, /Usage:/);
  }
});

test("a font which would take the Theme over the size of a Secret is refused", async (t) => {
  const full = await refused(await temporaryDirectory(t, theme), "Bulky Sans");
  assert.match(full.stderr, /^theme-tuner font: .*Bulky Sans.* 1 MiB/);

  // The Theme's files, with the font's, its rule and the imports, to the byte.
  const directory = await temporaryDirectory(t, theme);
  await font(directory, "Inter");
  const used = Object.values(await filesOf(directory)).reduce((sum, { length }) => sum + length, 0);
  const withLogo = (size: number) => ({ ...theme, "training-portal.html": '"logo.png"', "logo.png": Buffer.alloc(size) });
  const room = 1024 * 1024 - used - '"logo.png"'.length;
  const fits = await temporaryDirectory(t, withLogo(room));
  assert.equal((await font(fits, "Inter")).code, 0);
  await assertSound(fits);
  await refused(await temporaryDirectory(t, withLogo(room + 1)), "Inter");
});

test("a file of the Theme which isn't a font it serves is never written over", async (t) => {
  for (const name of ["inter.woff2", "Inter.woff2", "Fonts.css"]) {
    const run = await refused(await temporaryDirectory(t, { ...theme, [name]: "mine" }), "Inter");
    assert.ok(run.stderr.includes(name), run.stderr);
  }
  for (const name of ["inter.woff2", "fonts.css", "training-portal.css"]) {
    const { [name]: _, ...rest } = theme;
    const directory = await temporaryDirectory(t, rest);
    const target = join(await temporaryDirectory(t, { file: "mine" }), "file");
    await symlink(target, join(directory, name));
    const run = await refused(directory, "Inter");
    assert.ok(run.stderr.includes(name), run.stderr);
    assert.equal(await readFile(target, "utf8"), "mine");
  }
});

test("a font stylesheet in which a rule would be lost is refused", async (t) => {
  for (const css of [".mine { color: red;\n", "/* Mine.\n"]) {
    const run = await refused(await temporaryDirectory(t, { ...theme, "fonts.css": css }), "Inter");
    assert.match(run.stderr, /fonts\.css/);
  }
});

test("misuse exits 2 with the usage of font, and writes nothing", async (t) => {
  const directory = await temporaryDirectory(t, theme);
  const misuses = [
    [],
    ["Inter"],
    ["Inter", directory, directory],
    [" ", directory],
    ["Inter", join(directory, "missing")],
    ["Inter", join(directory, "training-portal.css")],
    ["Inter", directory, "--weight", "bold"],
    ["Inter", directory, "--weight", "400.5"],
    ["Inter", directory, "--weight", "1001"],
    ["Inter", directory, "--weight", ""],
    ["Inter", directory, "--wieght", "400"],
  ];
  for (const args of misuses) {
    const run = await themeTuner("font", ...fake.options, ...args);
    assert.equal(run.code, 2, args.join(" "));
    assert.equal(run.stdout, "");
    assert.match(run.stderr, /^Usage: theme-tuner\.ts font /m);
  }
  assert.deepEqual(Object.keys(await filesOf(directory)), pageStylesheets);
});

test("font --help prints its usage and exits 0", async () => {
  const run = await themeTuner("font", "--help");
  assert.equal(run.code, 0);
  assert.equal(run.stderr, "");
  assert.match(run.stdout, /^Usage: theme-tuner\.ts font /m);
  for (const option of ["--json", "--weight", "--catalogue", "--css2-api"]) assert.ok(run.stdout.includes(option));
});
