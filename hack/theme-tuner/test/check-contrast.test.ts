import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { checkout, temporaryDirectory, themeTuner } from "./command-line.ts";

const defaultTheme = join(
  checkout,
  "installer/charts/educates-training-platform/charts/session-manager/files/default-website-theme",
);

// A warning as `check --json` gives it.
interface Warning {
  rule: string;
  file: string | null;
  line: number | null;
  message: string;
  text: string;
  background: string;
  mode: string;
  ratio: number | null;
  components: string[];
}

// The pair, the mode and the ratio of each warning, with Educates' prefix left
// out.
function pairs(warnings: Warning[]): string[] {
  return warnings.map(({ text, background, mode, ratio }) =>
    `${text} on ${background}, ${mode}: ${ratio}`.replaceAll("--educates-", ""),
  );
}

test("Educates' own palette is below 4.5:1 in seven places", async () => {
  const run = await themeTuner("check", "--json", defaultTheme);
  assert.equal(run.stderr, "");
  assert.equal(run.code, 0);
  const { sound, mistakes, warnings } = JSON.parse(run.stdout);
  assert.equal(sound, true);
  assert.deepEqual(mistakes, []);
  assert.deepEqual(pairs(warnings), [
    "terminal-black on terminal-background, dark: 3",
    "color-accent-strong on page-background, light: 4.27",
    "color-accent-strong on admonition-note-background, light: 3.42",
    "color-accent-strong on admonition-warning-background, light: 4.3",
    "color-accent-strong on admonition-danger-background, light: 3.7",
    "color-mix(in srgb, var(color-on-header) 85%, transparent) on color-header, light: 3.67",
    "color-ink-muted on action-body-background, dark: 4.15",
  ]);
  const [black, links, inNote, inWarning, inDanger, title, labels] = warnings as Warning[];
  assert.equal(black.rule, "low-contrast");
  assert.equal(black.file, "workshop-dashboard.css");
  assert.equal(black.line, 41);
  assert.deepEqual(black.components, ["Terminal"]);
  // Both of its colours are Educates' own, so no file of the Theme sets it.
  assert.equal(links.file, null);
  assert.equal(links.line, null);
  assert.ok(links.components.includes("Links"));
  assert.deepEqual(
    [inNote, inWarning, inDanger].map(({ components }) => components),
    [["Note"], ["Warning"], ["Danger"]],
  );
  assert.deepEqual(title.components, ["Titles in the instructions' bar"]);
  assert.deepEqual(labels.components, ["Action body and form"]);
});

// Runs `check --json` on a Theme of the files given, and returns the warnings
// it gives, once it is seen that they don't make it fail.
async function warningsIn(t: TestContext, files: Record<string, string>): Promise<Warning[]> {
  const run = await themeTuner("check", "--json", await temporaryDirectory(t, files));
  assert.equal(run.stderr, "");
  const { sound, mistakes, warnings } = JSON.parse(run.stdout);
  assert.deepEqual(mistakes, []);
  assert.equal(sound, true);
  assert.equal(run.code, 0);
  return warnings;
}

// The warnings of a Theme which has only a stylesheet for the portal, for one
// text and background.
async function portalWarnings(t: TestContext, css: string, text: string, background: string): Promise<Warning[]> {
  const warnings = await warningsIn(t, { "training-portal.css": css });
  return warnings.filter(
    (warning) => warning.text === `--educates-color-${text}` && warning.background === `--educates-color-${background}`,
  );
}

test("the warnings print as text, a line each with its file and line, and their number", async () => {
  const run = await themeTuner("check", defaultTheme);
  assert.equal(run.code, 0);
  const [black, links, inNote, inWarning, inDanger, title, labels, summary, ...rest] = run.stdout.trimEnd().split("\n");
  assert.ok(black.startsWith(`${join(defaultTheme, "workshop-dashboard.css")}:41: warning: `), black);
  assert.match(black, /--educates-terminal-black on --educates-terminal-background\b.* 3\.00:1 in dark mode\b/);
  assert.ok(links.startsWith(`${defaultTheme}: warning: `), links);
  assert.match(links, /--educates-color-accent-strong on --educates-page-background\b.* 4\.27:1 in light mode\b/);
  assert.match(inNote, /--educates-admonition-note-background\b.* 3\.42:1 in light mode\b.*\(Note\)$/);
  assert.match(inWarning, /--educates-admonition-warning-background\b.* 4\.30:1 in light mode\b.*\(Warning\)$/);
  assert.match(inDanger, /--educates-admonition-danger-background\b.* 3\.70:1 in light mode\b.*\(Danger\)$/);
  assert.match(title, / 85%, transparent\) on --educates-color-header\b.* 3\.67:1 in light mode\b.*\(Titles in the instructions' bar\)$/);
  assert.ok(labels.startsWith(`${defaultTheme}: warning: `), labels);
  assert.equal(summary, "No mistakes found, and 7 warnings.");
  assert.deepEqual(rest, []);
});

test("a Theme whose text is readable has no warnings", async (t) => {
  const read = (name: string) => readFile(join(defaultTheme, name), "utf8");
  const directory = await temporaryDirectory(t, {
    "training-portal.css": await read("training-portal.css"),
    "workshop-dashboard.css": (await read("workshop-dashboard.css")).replace("black: #6a747f", "black: #96a0ab"),
    "workshop-instructions.css": `${await read("workshop-instructions.css")}
:root { --educates-color-accent-strong: #0a58ca; --educates-color-header: #084298; }
[data-bs-theme="dark"] {
  --educates-color-accent-strong: #6ea8fe;
  --educates-color-header: #161b22;
  --educates-action-body-background: #161b22;
}
`,
  });
  const run = await themeTuner("check", directory);
  assert.equal(run.stdout, "No mistakes found.\n");
  assert.equal(run.code, 0);
});

// Each ratio is worked out from the rule of the instructions' stylesheet for the
// text, on the colours the Theme gives.
test("text which a stylesheet mixes from a token is judged as it is shown", async (t) => {
  const mixed = async (component: string, light: string, dark: string) => {
    const warnings = await warningsIn(t, {
      "workshop-instructions.css": `:root {\n  --educates-color-modes: light dark;\n  ${light};\n}
[data-bs-theme="dark"] {\n  ${dark};\n}
`,
      "workshop-dashboard.css": ":root { --educates-color-modes: light dark; }",
      "training-portal.css": ":root { --educates-color-modes: light dark; }",
    });
    return warnings.filter(({ text, components }) => text.startsWith("color-mix(") && components.join() === component);
  };
  // The current page in the table of contents, whose row has some of the accent
  // too.
  const row = "color-mix(in srgb, var(color-accent) 10%, transparent)";
  const current = `color-mix(in srgb, var(color-accent) 80%, var(--bs-emphasis-color)) on ${row}`;
  const accent = (color: string) => `--educates-color-accent: ${color}`;
  const pages = await mixed("Table of contents", accent("#ffd400"), accent("#505050"));
  assert.deepEqual(pages.map(({ line }) => line), [3, 6]);
  assert.deepEqual(pairs(pages), [`${current}, light: 2.17`, `${current}, dark: 3.78`]);
  // The header passes with the text as it is, at 4.54:1.
  const header = "--educates-color-header: #767676";
  const title = "color-mix(in srgb, var(color-on-header) 85%, transparent) on color-header";
  const titles = await mixed("Titles in the instructions' bar", header, header);
  assert.deepEqual(pairs(titles), [`${title}, light: 3.79`, `${title}, dark: 3.79`]);
});

test("a text mixed from a colour which can't be read has the reason of that colour", async (t) => {
  const css = ":root { --educates-color-accent: lch(50% 20 250); }";
  const warnings = await warningsIn(t, { "workshop-instructions.css": css });
  const mixed = warnings.find(({ text }) => text.startsWith("color-mix("));
  assert.equal(mixed?.rule, "unknown-contrast");
  assert.match(mixed.message, /, since --educates-color-accent is lch\(50% 20 250\), which isn't a colour the theme tuner can read \(/);
});

// White text on #999999 has a contrast of 2.85:1.
test("a colour is resolved as a web browser does, however it is written", async (t) => {
  const written = [
    "#999",
    "#999f",
    "#999999",
    "#999999FF",
    "rgb(153,153,153)",
    "rgb(153 153 153)",
    "rgb(60%, 60%, 60%)",
    "RGB(60% 153 60% / 100%)",
    "hsl(200, 0%, 60%)",
    "hsl(0.5turn 0% 60%)",
    "hwb(200 60% 40%)",
    "oklch(0.6829 0 0)",
    "oklab(68.29% 0 0)",
    "color-mix(in srgb, black 40%, white)",
    "color-mix(in srgb, 40% black, white)",
    "color-mix(in srgb, white, black 40%)",
    "color-mix(in srgb, black 60%, white 90%)",
    "color-mix(in srgb, black 20%, color-mix(in srgb, white, black 25%))",
    // Transparent, so the page's white shows through.
    "rgba(0, 0, 0, 0.4)",
    "rgb(0 0 0 / 40%)",
    "#0006",
    "color-mix(in srgb, black 40%, transparent)",
    "color-mix(in srgb, black 10%, black 30%)",
    "var(--brand)",
    "var( --brand )",
    "var(--Brand, #999)",
    "var(--unset, var(--brand))",
    "rgb(var(--brand-rgb))",
    "rgb(var(--unset, 153, 153, 153))",
    "rgba(var(--brand-rgb), 1)",
    "color-mix(in srgb, var(--brand) 50%, var(--brand))",
    "color-mix(in srgb, #000 40%, var(--educates-color-background))",
  ];
  await Promise.all(
    written.map(async (value) => {
      const css = `:root {
  --educates-color-accent: ${value};
  --brand: #999;
  --brand-rgb: 153, 153, 153;
}
`;
      const [warning, ...rest] = await portalWarnings(t, css, "on-accent", "accent");
      assert.equal(warning?.ratio, 2.85, value);
      assert.equal(warning.mode, "light");
      assert.deepEqual([warning.file, warning.line], ["training-portal.css", 2]);
      assert.deepEqual(rest, []);
    }),
  );
});

test("hues are read as a web browser does", async (t) => {
  // Black on blue, #0000ff, and on red, #ff0000, which has 5.25:1.
  await Promise.all(
    ["240", "240deg", "-120", "600", "4.18879rad", "266.66667grad"].map(async (hue) => {
      const css = `:root { --educates-color-accent: hsl(${hue} 100% 50%); --educates-color-on-accent: #000; }`;
      const [warning] = await portalWarnings(t, css, "on-accent", "accent");
      assert.equal(warning?.ratio, 2.44, hue);
    }),
  );
  const red = ":root { --educates-color-accent: hsl(0, 100%, 50%); --educates-color-on-accent: #000; }";
  assert.deepEqual(await portalWarnings(t, red, "on-accent", "accent"), []);
});

test("a contrast just below 4.5:1 isn't shown as 4.5:1", async (t) => {
  const css = ":root { --educates-color-accent: rgb(127, 116, 119); }";
  const [warning] = await portalWarnings(t, css, "on-accent", "accent");
  assert.equal(warning?.ratio, 4.49);
});

test("a colour which can't be resolved is said to be so, with the reason", async (t) => {
  const unresolved: Record<string, RegExp> = {
    "lch(50% 20 250)": /--educates-color-accent is lch\(50% 20 250\)/,
    "oklch(0.6 0.2 250 / 50%)": /--educates-color-accent is oklch\(0\.6 0\.2 250 \/ 50%\)/,
    tomatoe: /--educates-color-accent is tomatoe\b/,
    "": /--educates-color-accent is blank/,
    initial: /--educates-color-accent isn't set/,
    "var(--brand)": /--brand isn't set/,
    "var(--educates-color-header)": /--educates-color-(?:accent|header) refers to itself/,
    "rgb(var(--brand-rgb), 1, 2)": /--brand-rgb isn't set/,
    "rgb(1 2)": /rgb\(1 2\)/,
    "rgb(50%, 1, 2)": /rgb\(50%, 1, 2\)/,
    "hsl(120, 50, 50)": /hsl\(120, 50, 50\)/,
    "rgb(calc(1 + 1) 2 3)": /calc/,
    "color-mix(in oklab, black, white)": /in oklab/,
    "color-mix(in srgb, black 0%, white 0%)": /black 0%, white 0%/,
    "color-mix(in srgb, black, blurple)": /blurple/,
    "#999 #999": /#999 #999/,
  };
  await Promise.all(
    Object.entries(unresolved).map(async ([value, reason]) => {
      const css = `:root { --educates-color-accent: ${value}; }`;
      const [warning, ...rest] = await portalWarnings(t, css, "on-accent", "accent");
      assert.equal(warning?.rule, "unknown-contrast", value);
      assert.equal(warning.ratio, null);
      assert.equal(warning.mode, "light");
      assert.match(warning.message, reason);
      assert.match(warning.message, /--educates-color-on-accent on --educates-color-accent in light mode/);
      assert.deepEqual(rest, []);
    }),
  );
});

test("a value which isn't a colour is told from one the tool can't read", async (t) => {
  const reasons: Record<string, string> = {
    "#4985ff#9dbcff": "isn't a colour",
    tomatoe: "isn't a colour",
    "rgb(1 2)": "isn't a colour",
    "lch(50% 20 250)": "isn't a colour the theme tuner can read",
    "color-mix(in oklab, black, white)": "isn't a colour the theme tuner can read",
    "rgb(calc(1 + 1) 2 3)": "isn't a colour the theme tuner can read",
  };
  await Promise.all(
    Object.entries(reasons).map(async ([value, reason]) => {
      const [warning] = await portalWarnings(t, `:root { --educates-color-accent: ${value}; }`, "on-accent", "accent");
      assert.equal(warning?.rule, "unknown-contrast", value);
      const said = `can't be told, since --educates-color-accent is ${value}, which ${reason} (`;
      assert.ok(warning.message.includes(said), warning.message);
    }),
  );
});

test("a transparent colour is laid over what is under it", async (t) => {
  const warnings = await warningsIn(t, {
    "workshop-instructions.css": `:root {
  --educates-page-background: #000;
  --educates-code-background: rgba(255, 255, 255, 0.4);
  --educates-code-ink: #000;
  --educates-color-ink-muted: rgba(0, 0, 0, 0.4);
}
`,
  });
  const ratio = (text: string, background: string) =>
    warnings.find((warning) => warning.text === text && warning.background === background)?.ratio;
  // Black on #666666, which is what the code's background gives on black.
  assert.equal(ratio("--educates-code-ink", "--educates-code-background"), 3.66);
  // #999999 on white, which is what the text gives there, and black on black.
  assert.equal(ratio("--educates-color-ink-muted", "--educates-color-background"), 2.85);
  assert.equal(ratio("--educates-color-ink-muted", "--educates-page-background"), 1);
});

test("what shows through a transparent page can't be told", async (t) => {
  const css = ":root { --educates-color-background: rgba(255, 255, 255, 0.5); }";
  const [warning] = await portalWarnings(t, css, "ink", "background");
  assert.equal(warning?.rule, "unknown-contrast");
  assert.match(warning.message, /--educates-color-background is transparent/);
});

test("each mode the Theme offers is checked, and no other", async (t) => {
  const css = (modes: string) => `:root { ${modes} --educates-color-on-accent: #0d6efd; }
[data-bs-theme="dark"] { --educates-color-on-accent: #0b5ed7; }
`;
  const offered = async (modes: string) => {
    const declaration = modes && `--educates-color-modes: ${modes};`;
    const warnings = await warningsIn(t, {
      "training-portal.css": css(declaration),
      "workshop-dashboard.css": `:root { ${declaration} }`,
      "workshop-instructions.css": `:root { ${declaration} }`,
    });
    return warnings
      .filter(({ text, file }) => text === "--educates-color-on-accent" && file === "training-portal.css")
      .map(({ mode, line, ratio }) => `${mode} ${line} ${ratio}`);
  };
  assert.deepEqual(await offered(""), ["light 1 1"]);
  assert.deepEqual(await offered("light"), ["light 1 1"]);
  assert.deepEqual(await offered("dark"), ["dark 2 1.3"]);
  assert.deepEqual(await offered("light dark"), ["light 1 1", "dark 2 1.3"]);
});

test("the accent follows its Bootstrap triplet, and the header the accent", async (t) => {
  const warnings = await warningsIn(t, {
    "training-portal.css": ":root {\n  --bs-primary-rgb: 153, 153, 153;\n  --bs-link-color-rgb: 153, 153, 153;\n}\n",
  });
  const own = warnings.filter(({ file }) => file === "training-portal.css");
  assert.deepEqual(
    own.map((warning) => `${warning.line} ${pairs([warning])}`),
    [
      "2 color-on-accent on color-accent, light: 2.85",
      "2 color-on-header on color-header, light: 2.85",
      "3 color-accent-strong on color-background, light: 2.85",
    ],
  );
});

// Of the values these give the accent, #999999 is too light for the white text
// on it, and black isn't.
test("of several values, the one a web browser takes is checked", async (t) => {
  const low: Record<string, string> = {
    "the last": ":root { --educates-color-accent: #000; } :root { --educates-color-accent: #999; }",
    "the most specific":
      ':root[data-bs-theme="light"] { --educates-color-accent: #999; } :root { --educates-color-accent: #000; }',
    "an important one": ":root { --educates-color-accent: #999 !important; --educates-color-accent: #000; }",
    "one for light mode": ":root { --educates-color-accent: #000; } [data-bs-theme=light] { --educates-color-accent: #999; }",
    "on html, for a property of the Theme's own":
      "html { --brand: #999; } :root { --educates-color-accent: var(--brand); }",
    "one of several selectors": ".card, :root { --educates-color-accent: #999; }",
    "for any mode but dark":
      ":root { --educates-color-accent: #000; } :root:not([data-bs-theme='dark']) { --educates-color-accent: #999; }",
    "for any mode": "[data-bs-theme] { --educates-color-accent: #999; }",
    "in :is()": ":is(:root) { --educates-color-accent: #999; }",
    "in :where(), for a property of the Theme's own":
      ":where(:root) { --brand: #999; } :root { --educates-color-accent: var(--brand); }",
  };
  const readable: Record<string, string> = {
    "less specific than Educates' own": "html { --educates-color-accent: #999; }",
    "in :where(), less specific too": ":where(:root) { --educates-color-accent: #999; }",
    "for any mode but light": ":root:not([data-bs-theme=light]) { --educates-color-accent: #999; }",
    "for a part of the page": ":root .card { --educates-color-accent: #999; }",
    "for dark mode": "[data-bs-theme='dark'] { --educates-color-accent: #999; }",
    "for print": "@media print { :root { --educates-color-accent: #999; } }",
  };
  const ratios = async (css: string) =>
    (await portalWarnings(t, css, "on-accent", "accent")).map(({ ratio }) => ratio);
  await Promise.all([
    ...Object.entries(low).map(async ([name, css]) => assert.deepEqual(await ratios(css), [2.85], name)),
    ...Object.entries(readable).map(async ([name, css]) => assert.deepEqual(await ratios(css), [], name)),
  ]);
});

test("a value in a stylesheet the Theme imports is named by its own place", async (t) => {
  const warnings = await warningsIn(t, {
    "training-portal.css": '@import "tokens.css";\n',
    "workshop-dashboard.css": '@import "tokens.css";\n',
    "tokens.css": "/* The tokens. */\n:root { --educates-color-accent: #999; }\n",
  });
  const accent = warnings.filter(({ background }) => background === "--educates-color-accent");
  assert.deepEqual(pairs(accent), ["color-on-accent on color-accent, light: 2.85"]);
  assert.deepEqual([accent[0].file, accent[0].line], ["tokens.css", 2]);
});

test("a terminal colour left unset in light mode is the terminal's own", async (t) => {
  const warnings = await warningsIn(t, {
    "workshop-dashboard.css": ":root { --educates-terminal-background: #fff; --educates-terminal-green: ; }\n",
  });
  const ratio = (name: string) =>
    warnings.find(({ text }) => text === `--educates-terminal-${name}`)?.ratio;
  // White, #4e9a06 and #cc0000 on white.
  assert.equal(ratio("foreground"), 1);
  assert.equal(ratio("green"), 3.53);
  assert.equal(ratio("red"), undefined);
});

test("a terminal colour the terminal can't read fails the check, and its contrast can't be told", async (t) => {
  const css = `:root {
  --educates-terminal-background: #fff;
  --educates-terminal-red: var(--educates-color-accent-soft);
  --educates-terminal-green: color-mix(in srgb, black, white);
}
`;
  const run = await themeTuner("check", "--json", await temporaryDirectory(t, { "workshop-dashboard.css": css }));
  assert.equal(run.code, 1);
  const { mistakes, warnings } = JSON.parse(run.stdout);
  assert.deepEqual(
    mistakes.map(({ rule, line }: { rule: string; line: number }) => `${rule} ${line}`),
    ["terminal-value 3", "terminal-value 4"],
  );
  for (const [name, line] of [["red", 3], ["green", 4]]) {
    const warning = warnings.find(({ text }: Warning) => text === `--educates-terminal-${name}`);
    assert.equal(warning?.rule, "unknown-contrast");
    assert.equal(warning.line, line);
    assert.match(warning.message, /which the terminals can't read/);
  }
});

test("a terminal colour given as a var() has the contrast of what it resolves to", async (t) => {
  const warnings = await warningsIn(t, {
    "workshop-dashboard.css": `:root {
  --educates-terminal-background: var(--educates-color-background);
  --educates-terminal-red: var(--grey);
  --educates-terminal-green: rgb(var(--grey-rgb));
  --educates-terminal-blue: var(--educates-color-ink);
  --grey: #999;
  --grey-rgb: 153, 153, 153;
}
`,
  });
  const found = (name: string) => {
    const warning = warnings.find(({ text }) => text === `--educates-terminal-${name}`);
    return warning && `${warning.line} ${warning.ratio}`;
  };
  assert.equal(found("red"), "3 2.85");
  assert.equal(found("green"), "4 2.85");
  assert.equal(found("blue"), undefined);
});

// The tokens a warning says are set where they aren't read, each with its file
// and line.
function unread(warnings: Warning[]): string[] {
  return warnings
    .filter(({ rule }) => rule === "unread-token")
    .map((warning) => `${(warning as unknown as { token: string }).token} ${warning.file}:${warning.line}`);
}

test("a token set where the check doesn't read it is named, with its place", async (t) => {
  const elsewhere: Record<string, string> = {
    ".card": ".card {\n  --educates-color-accent: #999; }",
    "body": "body {\n  --educates-color-accent: #999; }",
    "*": "* {\n  --educates-color-accent: #999; }",
    ":root .card": ":root .card {\n  --educates-color-accent: #999; }",
    // It matches every element of a dark page but the root element.
    ':not([data-bs-theme="dark"])': ':not([data-bs-theme="dark"]) {\n  --educates-color-accent: #999; }',
    "@media print :root": "@media print { :root {\n  --educates-color-accent: #999; } }",
    "@supports (color: red) :root": "@supports (color: red) { :root {\n  --educates-color-accent: #999; } }",
    // The card keeps the first value, and the rest of the page has the second.
    ".card, :root": ".card, :root {\n  --educates-color-accent: #999; } :root { --educates-color-accent: #000; }",
  };
  await Promise.all(
    Object.entries(elsewhere).map(async ([rule, css]) => {
      const warnings = await warningsIn(t, { "training-portal.css": css });
      assert.deepEqual(unread(warnings), ["--educates-color-accent training-portal.css:2"], rule);
      const { message, components } = warnings.find((warning) => warning.rule === "unread-token")!;
      assert.ok(message.includes(`--educates-color-accent is set under ${rule},`), message);
      assert.match(message, /wasn't judged/);
      assert.ok(components.includes("Primary buttons"), message);
      // The pair is judged by the value the rest of the page has.
      assert.deepEqual(await portalWarnings(t, css, "on-accent", "accent"), [], rule);
    }),
  );
});

test("a property a token takes its value from is named too, and so is one in a conditional import", async (t) => {
  const warnings = await warningsIn(t, {
    "training-portal.css": `@import "print.css" print;
:root { --educates-color-accent: var(--brand); --brand: #000; }
.card { --brand: #999; }
.navbar { --bs-link-color-rgb: 153, 153, 153; }
`,
    "print.css": ":root { --educates-color-on-accent: #999; }\n",
  });
  assert.deepEqual(unread(warnings), [
    "--educates-color-on-accent print.css:1",
    "--brand training-portal.css:3",
    "--bs-link-color-rgb training-portal.css:4",
  ]);
});

test("a token no pair uses, or whose value the page has anyway, isn't named", async (t) => {
  const warnings = await warningsIn(t, {
    "training-portal.css": `:root, .card { --educates-color-accent: #000; }
.card { --educates-radius-card: 0; --educates-font-sans: serif; --example: #999; }
[data-bs-theme="dark"], html, :root:not([data-bs-theme="dark"]) { --educates-color-line: #000; }
[data-bs-theme="dark"] { --educates-color-ink: #fff; }
`,
  });
  assert.deepEqual(unread(warnings), []);
});
