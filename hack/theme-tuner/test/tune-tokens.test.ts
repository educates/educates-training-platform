import assert from "node:assert/strict";
import { readFile, realpath, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { checkout, temporaryDirectory } from "./command-line.ts";
import { openTuner, type Tuner } from "./tuner.ts";

// The declarations are on the lines the tests name.
const theme = {
  "workshop-dashboard.css": `:root {
  --educates-color-modes: light dark;
  --educates-color-accent: #a0522d;
  --educates-terminal-red: #dc322f;
}

[data-bs-theme="dark"] {
  --educates-color-accent: #d2875f;
}
`,
  "workshop-instructions.css": `:root {
  --educates-color-modes: light dark;
  --educates-color-accent: #a0522d;
  --educates-code-background: #fffbe6;
}

[data-bs-theme="dark"] {
  --educates-color-accent: #d2875f;
  --educates-code-background: #2b2618;
}
`,
  "training-portal.css": `:root {
  --educates-color-modes: light dark;
  --educates-color-accent: #a0522d;
}

[data-bs-theme="dark"] {
  --educates-color-accent: #d2875f;
}
`,
};

interface Place {
  value: string;
  file: string;
  line: number;
}

interface Catalogue {
  theme: string;
  tokens: ({ name: string } & Record<string, any>)[];
  pages: Record<string, {
    stylesheet: string;
    modes: string[];
    modesPlace: Place | null;
    values: Record<string, Record<string, Place & { by: string; fromLight?: boolean }>>;
    own: Record<string, Record<string, Place>>;
  }>;
}

async function catalogueOf(tuner: Tuner): Promise<Catalogue> {
  const answer = await tuner.ask("/api/tokens");
  assert.equal(answer.status, 200, answer.text);
  assert.match(answer.headers["content-type"]!, /^application\/json/);
  return JSON.parse(answer.text);
}

const open = async (t: TestContext, files: Record<string, string>) =>
  catalogueOf(await openTuner(t, await temporaryDirectory(t, files)));

const token = (catalogue: Catalogue, name: string) => catalogue.tokens.find((token) => token.name === name)!;

test("a token the Theme sets has the Theme's value in each mode, with its file and line", async (t) => {
  const { pages } = await open(t, theme);
  for (const [page, file] of [
    ["dashboard", "workshop-dashboard.css"],
    ["portal", "training-portal.css"],
  ]) {
    const { light, dark } = pages[page].values;
    const dashboard = page === "dashboard";
    assert.deepEqual(light["--educates-color-accent"], { value: "#a0522d", file, line: 3, by: "theme" });
    assert.deepEqual(dark["--educates-color-accent"], { value: "#d2875f", file, line: dashboard ? 8 : 7, by: "theme" });
  }
});

test("a token the Theme leaves unset has Educates' own value, with the place in the checkout", async (t) => {
  const { pages } = await open(t, theme);
  const { values, own } = pages.dashboard;
  for (const [mode, name, value] of [
    ["light", "--educates-color-background", "#fff"],
    ["dark", "--educates-color-background", "#0d1117"],
    ["dark", "--educates-terminal-blue", "#58a6ff"],
  ]) {
    const { by, ...place } = values[mode][name];
    assert.equal(by, "educates");
    assert.equal(place.value, value);
    assert.deepEqual(own[mode][name], place);
    const lines = (await readFile(join(checkout, place.file), "utf8")).split("\n");
    assert.ok(lines[place.line - 1].includes(`${name}: ${value};`), `${place.file}:${place.line}`);
  }
});

test("Educates' own value is there beside the Theme's, and a terminal colour has none in light mode", async (t) => {
  const { pages } = await open(t, theme);
  const { values, own } = pages.dashboard;
  assert.equal(own.light["--educates-color-accent"].value, "rgb(var(--bs-primary-rgb))");
  assert.equal(own.light["--bs-primary-rgb"].value, "13,110,253");
  assert.equal(own.dark["--educates-terminal-red"].value, "#e66b62");
  assert.ok(!("--educates-terminal-red" in own.light));
  assert.ok(!("--educates-terminal-blue" in values.light));
});

test("a light value the dark mode keeps is told from a dark one", async (t) => {
  const { pages } = await open(t, theme);
  const { dark } = pages.dashboard.values;
  const file = "workshop-dashboard.css";
  assert.deepEqual(dark["--educates-terminal-red"], { value: "#dc322f", file, line: 4, by: "theme", fromLight: true });
  assert.ok(!("fromLight" in dark["--educates-color-accent"]));
});

test("each token is listed with its kind, its pages and what it holds", async (t) => {
  const catalogue = await open(t, theme);
  const { disagreement, elsewhere, ...accent } = token(catalogue, "--educates-color-accent");
  assert.deepEqual(accent, {
    name: "--educates-color-accent",
    kind: "role",
    pages: ["dashboard", "instructions", "portal"],
    holds: "color",
    triplet: "--bs-primary-rgb",
  });
  assert.equal(token(catalogue, "--educates-color-accent-strong").triplet, "--bs-link-color-rgb");
  for (const [name, kind, pages, holds] of [
    ["--educates-font-sans", "role", "dashboard instructions portal", "other"],
    ["--educates-code-background", "component", "instructions dashboard", "color"],
    ["--educates-terminal-red", "terminal", "dashboard", "color"],
    ["--educates-terminal-font-size", "terminal", "dashboard", "other"],
  ]) {
    const found = token(catalogue, name);
    assert.deepEqual([found.kind, found.pages.join(" "), found.holds], [kind, pages, holds], name);
  }
  assert.equal(token(catalogue, "--educates-color-modes"), undefined);
});

test("each page has the modes its stylesheet declares, and light alone when it declares none", async (t) => {
  const { pages } = await open(t, {
    ...theme,
    "workshop-instructions.css": "/* No modes. */\n",
    "training-portal.css": `:root {\n  --educates-color-modes: dark;\n}\n`,
  });
  assert.deepEqual(pages.dashboard.modes, ["light", "dark"]);
  assert.deepEqual(pages.dashboard.modesPlace, { value: "light dark", file: "workshop-dashboard.css", line: 2 });
  assert.deepEqual(pages.instructions.modes, ["light"]);
  assert.equal(pages.instructions.modesPlace, null);
  assert.deepEqual(pages.portal.modes, ["dark"]);
  assert.equal(pages.portal.stylesheet, "training-portal.css");
});

test("a token which the Theme's files give different values has each of them", async (t) => {
  const portal = theme["training-portal.css"].replace("#a0522d", "#2f4f4f");
  const instructions = theme["workshop-instructions.css"].replace(/ +--educates-color-accent: #d2875f;\n/, "");
  const catalogue = await open(t, { ...theme, "training-portal.css": portal, "workshop-instructions.css": instructions });
  assert.deepEqual(token(catalogue, "--educates-color-accent").disagreement, {
    light: [
      { stylesheet: "workshop-dashboard.css", value: "#a0522d", file: "workshop-dashboard.css", line: 3 },
      { stylesheet: "workshop-instructions.css", value: "#a0522d", file: "workshop-instructions.css", line: 3 },
      { stylesheet: "training-portal.css", value: "#2f4f4f", file: "training-portal.css", line: 3 },
    ],
    dark: [
      { stylesheet: "workshop-dashboard.css", value: "#d2875f", file: "workshop-dashboard.css", line: 8 },
      { stylesheet: "workshop-instructions.css", value: "#a0522d", file: "workshop-instructions.css", line: 3 },
      { stylesheet: "training-portal.css", value: "#d2875f", file: "training-portal.css", line: 7 },
    ],
  });
});

test("a role token one file leaves out differs, and a component token the dashboard doesn't read doesn't", async (t) => {
  const portal = theme["training-portal.css"].replace(/ +--educates-color-accent: #a0522d;\n/, "");
  const catalogue = await open(t, { ...theme, "training-portal.css": portal });
  const { light, dark } = token(catalogue, "--educates-color-accent").disagreement;
  assert.deepEqual(light.at(-1), { stylesheet: "training-portal.css", value: null });
  assert.equal(dark, undefined);
  assert.deepEqual(token(catalogue, "--educates-code-background").disagreement, {});
  assert.deepEqual(token(catalogue, "--educates-color-line").disagreement, {});
});

test("a token set in a rule for part of the page, or for some times, is listed as set elsewhere", async (t) => {
  const catalogue = await open(t, {
    ...theme,
    "workshop-dashboard.css": `${theme["workshop-dashboard.css"]}
#workarea-nav {
  --educates-color-accent: teal;
}

@media (width > 1200px) {
  :root {
    --educates-color-accent: navy;
  }
}
`,
  });
  const file = "workshop-dashboard.css";
  assert.deepEqual(token(catalogue, "--educates-color-accent").elsewhere, [
    { value: "teal", file, line: 12, where: "#workarea-nav" },
    { value: "navy", file, line: 17, where: "@media (width > 1200px) :root" },
  ]);
  assert.deepEqual(token(catalogue, "--educates-color-header").elsewhere, []);
  assert.equal(catalogue.pages.dashboard.values.light["--educates-color-accent"].value, "#a0522d");
});

test("a token set for the page and for a part of it in one rule isn't listed as set elsewhere", async (t) => {
  const css = `:root, .card {\n  --educates-color-accent: teal;\n}\n`;
  const catalogue = await open(t, { ...theme, "workshop-dashboard.css": css });
  assert.deepEqual(token(catalogue, "--educates-color-accent").elsewhere, []);
  assert.equal(catalogue.pages.dashboard.values.light["--educates-color-accent"].value, "teal");
});

test("tokens which the stylesheets import from one file are placed in it", async (t) => {
  const imported = { "tokens.css": ":root {\n  --educates-color-accent: teal;\n}\n" };
  const sheets = Object.fromEntries(Object.keys(theme).map((name) => [name, '@import url("tokens.css");\n']));
  const catalogue = await open(t, { ...sheets, ...imported });
  for (const page of ["dashboard", "instructions", "portal"]) {
    const { light } = catalogue.pages[page].values;
    assert.deepEqual(light["--educates-color-accent"], { value: "teal", file: "tokens.css", line: 2, by: "theme" });
  }
  assert.deepEqual(token(catalogue, "--educates-color-accent").disagreement, {});
});

test("the tokens are read again each time, and say which Theme they are of", async (t) => {
  const directory = await temporaryDirectory(t, theme);
  const tuner = await openTuner(t, directory);
  assert.equal((await catalogueOf(tuner)).theme, await realpath(directory));
  await writeFile(join(directory, "workshop-dashboard.css"), ":root { --educates-color-accent: teal; }\n");
  assert.equal((await catalogueOf(tuner)).pages.dashboard.values.light["--educates-color-accent"].value, "teal");
});

test("files which give a token the same colour, one through its triplet or written another way, don't differ", async (t) => {
  const catalogue = await open(t, {
    "workshop-dashboard.css": ":root {\n  --bs-primary-rgb: 160, 82, 45;\n}\n",
    "workshop-instructions.css": ":root {\n  --educates-color-accent: #A0522D;\n}\n",
    "training-portal.css": ":root {\n  --educates-color-accent: sienna;\n}\n",
  });
  assert.deepEqual(token(catalogue, "--educates-color-accent").disagreement, {});
});

test("a token which a file sets through its triplet alone differs by that value", async (t) => {
  const file = "workshop-dashboard.css";
  const catalogue = await open(t, { ...theme, [file]: ":root {\n  --bs-primary-rgb: 10, 120, 90;\n}\n" });
  const { light } = token(catalogue, "--educates-color-accent").disagreement;
  assert.deepEqual(light[0], { stylesheet: file, value: "rgb(10, 120, 90)", file, line: 2 });
});

test("a token is compared in the files of the pages which offer the mode", async (t) => {
  const catalogue = await open(t, {
    ...theme,
    "training-portal.css": ":root {\n  --educates-color-modes: light;\n  --educates-color-accent: #a0522d;\n}\n",
  });
  assert.deepEqual(token(catalogue, "--educates-color-accent").disagreement, {});
});
