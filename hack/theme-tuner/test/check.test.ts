import assert from "node:assert/strict";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { checkout, temporaryCheckout, temporaryDirectory, themeTuner } from "./command-line.ts";

// A sound Theme, which offers both modes and sets some tokens of each kind.
// Each test of a mistake makes that one mistake in it.
const soundTheme = {
  "training-portal.css": `:root {
  --educates-color-modes: light dark;
  --educates-color-accent: #a0522d;
}

[data-bs-theme="dark"] {
  --educates-color-accent: #d2875f;
}
`,
  "workshop-dashboard.css": `/* The Theme of workshops.example.com. */

:root {
  --educates-color-modes: light dark;
  --educates-color-accent: #a0522d;
  --educates-terminal-background: #fdf6e3;
}

[data-bs-theme="dark"] {
  --educates-color-accent: #d2875f;
  --educates-terminal-background: #1c2626;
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
};

// A mistake as `check --json` gives it.
interface Mistake {
  rule: string;
  file: string | null;
  line: number | null;
  message: string;
}

// Runs `check --json` on a Theme of the files given, and returns the mistakes
// it finds, once its exit code and its verdict are seen to agree with them.
async function mistakesIn(t: TestContext, files: Record<string, string | Buffer>): Promise<Mistake[]> {
  const run = await themeTuner("check", "--json", await temporaryDirectory(t, files));
  assert.equal(run.stderr, "");
  const { sound, mistakes } = JSON.parse(run.stdout) as { sound: boolean; mistakes: Mistake[] };
  assert.equal(sound, mistakes.length === 0);
  assert.equal(run.code, sound ? 0 : 1);
  return mistakes;
}

// The rule, file and line of each mistake, leaving out its message.
function places(mistakes: Mistake[]): string[] {
  return mistakes.map(({ rule, file, line }) => `${rule} ${file ?? "-"}:${line ?? "-"}`);
}

test("a sound Theme passes", async (t) => {
  assert.deepEqual(await mistakesIn(t, soundTheme), []);
});

test("the findings print as text, a line each with its file and line, and then their number", async (t) => {
  const directory = await temporaryDirectory(t, {
    ...soundTheme,
    "workshop-instructions.css": soundTheme["workshop-instructions.css"].replaceAll("background", "backgruond"),
  });
  const run = await themeTuner("check", directory);
  assert.equal(run.code, 1);
  assert.equal(run.stderr, "");
  const lines = run.stdout.trimEnd().split("\n").filter((line) => !line.includes(": warning: "));
  const [first, second, summary, ...rest] = lines;
  assert.ok(first.startsWith(`${join(directory, "workshop-instructions.css")}:4: --educates-code-backgruond `), first);
  assert.ok(second.startsWith(`${join(directory, "workshop-instructions.css")}:9: --educates-code-backgruond `), second);
  assert.match(summary, /^2 mistakes found\b/);
  assert.deepEqual(rest, []);
});

test("a sound Theme says so as text", async (t) => {
  const run = await themeTuner("check", await temporaryDirectory(t, soundTheme));
  assert.equal(run.code, 0);
  assert.match(run.stdout, /^No mistakes found\b/m);
});

test("check without a directory exits 2 with its own usage", async () => {
  const run = await themeTuner("check");
  assert.equal(run.code, 2);
  assert.equal(run.stdout, "");
  assert.match(run.stderr, /^Usage: theme-tuner\.ts check /m);
});

test("a directory which doesn't exist is misuse", async (t) => {
  const missing = join(await temporaryDirectory(t, {}), "theme");
  const run = await themeTuner("check", missing);
  assert.equal(run.code, 2);
  assert.ok(run.stderr.includes(missing));
  assert.match(run.stderr, /^Usage: theme-tuner\.ts check /m);
});

test("a file in place of the directory is misuse", async (t) => {
  const directory = await temporaryDirectory(t, soundTheme);
  const run = await themeTuner("check", join(directory, "workshop-dashboard.css"));
  assert.equal(run.code, 2);
  assert.match(run.stderr, /^Usage: theme-tuner\.ts check /m);
});

test("an unknown option and a second directory are misuse", async (t) => {
  const directory = await temporaryDirectory(t, soundTheme);
  for (const args of [[directory, "--jsn"], [directory, directory]]) {
    const run = await themeTuner("check", ...args);
    assert.equal(run.code, 2, args.join(" "));
    assert.equal(run.stdout, "");
    assert.match(run.stderr, /^Usage: theme-tuner\.ts check /m);
  }
});

test("check --help prints its usage and exits 0", async () => {
  const run = await themeTuner("check", "--help");
  assert.equal(run.code, 0);
  assert.equal(run.stderr, "");
  assert.match(run.stdout, /^Usage: theme-tuner\.ts check /m);
});

test("a property that isn't a token is a mistake, wherever it is set or read", async (t) => {
  const mistakes = await mistakesIn(t, {
    ...soundTheme,
    "training-portal.css": `${soundTheme["training-portal.css"]}
/* --educates-color-acent: red; */
.navbar::after { content: "--educates-color-acent: red;" }
.card{color:var( --educates-color-acent );--educates-colour-line:#ccc}
@media (min-width: 60em) {
  .card {
    background: linear-gradient(
      var(--educates-color-surface),
      var(--educates-color-surfaces, white)
    );
  }
}
`,
  });
  assert.deepEqual(places(mistakes), [
    "unknown-token training-portal.css:12",
    "unknown-token training-portal.css:12",
    "unknown-token training-portal.css:17",
  ]);
  assert.match(mistakes[0].message, /--educates-color-acent\b/);
  assert.match(mistakes[1].message, /--educates-colour-line\b/);
  assert.match(mistakes[2].message, /--educates-color-surfaces\b/);
});

// The sound Theme with declarations added to the rule on :root of its
// workshop-dashboard.css, from line 7, and to the one for its dark mode.
function withDashboardTokens(light: string[], dark: string[] = light): Record<string, string> {
  const lines = (declarations: string[]) => declarations.map((declaration) => `  ${declaration}\n`).join("");
  return {
    ...soundTheme,
    "workshop-dashboard.css": soundTheme["workshop-dashboard.css"]
      .replace("#fdf6e3;\n", `#fdf6e3;\n${lines(light)}`)
      .replace("#1c2626;\n", `#1c2626;\n${lines(dark)}`),
  };
}

test("a terminal colour the terminal can't read is a mistake", async (t) => {
  const unreadable = [
    "color-mix(in srgb, red 50%, white)",
    "blurple",
    "#12345",
    "#12345g",
    "transparent",
    "rgb(1 2 3 / 50%)",
    "rgba(1, 2, 3, 50%)",
    "hsla(120, 50%, 50%, 0.5)",
    "light-dark(red, blue)",
    "red blue",
  ];
  const mistakes = await mistakesIn(
    t,
    withDashboardTokens(
      unreadable.map((value) => `--educates-terminal-red: ${value};`),
      ["--educates-terminal-red: #e66b62;"],
    ),
  );
  assert.deepEqual(
    places(mistakes),
    unreadable.map((_, index) => `terminal-value workshop-dashboard.css:${7 + index}`),
  );
  for (const [index, value] of unreadable.entries()) {
    assert.ok(mistakes[index].message.includes(value), mistakes[index].message);
    assert.match(mistakes[index].message, /--educates-terminal-red\b/);
  }
});

test("a terminal colour the terminal reads, or one left unset, is sound", async (t) => {
  const readable = [
    "#abc",
    "#abcd",
    "#AABBCC",
    "#aabbccdd",
    "rgb(1,2,3)",
    "rgba( 1, 2, 3, .5 )",
    "rgba(1, 2, 3, 0.25) /* a quarter */",
    "White",
    "rgb(1 2 3)",
    "rgb(1 2 3 / 100%)",
    "hsl(120 50% 50%)",
    "oklch(0.5 0.1 120)",
    "color(srgb 1 0 0)",
    "rgb(none 1 2)",
    "",
    "initial",
  ];
  assert.deepEqual(
    await mistakesIn(t, withDashboardTokens(readable.map((value) => `--educates-terminal-red: ${value};`))),
    [],
  );
});

// The sound Theme with a value for the terminals' red, and with properties of the
// Theme's own, in both modes.
function withRed(value: string, properties = ""): Record<string, string> {
  return withDashboardTokens([`--educates-terminal-red: ${value}; ${properties}`]);
}

test("a terminal colour given as a var() is sound when it resolves to one the terminal reads", async (t) => {
  const sound: [value: string, properties?: string][] = [
    // Educates' own, and those of Bootstrap, which are written with commas.
    ["var(--educates-color-ink)"],
    ["rgb(var(--bs-primary-rgb))"],
    ["rgba(var(--bs-primary-rgb), 0.5)"],
    // The Theme's own.
    ["var( --educates-color-accent )"],
    ["VAR(--red)", "--red: #a00;"],
    ["var(--red)", "--red: rgba(1, 2, 3, 0.2);"],
    // Through several, one of them Educates' own, rgb(var(--bs-link-color-rgb)).
    ["var(--one)", "--one: var(--two); --two: var(--three); --three: #a00;"],
    ["var(--educates-color-accent-strong)", "--bs-link-color-rgb: 1, 2, 3;"],
    // The fallback, where the property has no value.
    ["var(--unset, #a00)"],
    ["var(--unset, var(--unset-too, var(--educates-color-ink)))"],
    ["var(--broken, #a00)", "--broken: var(--unset);"],
    // Such as one which leads back to itself, and is referred to from outside
    // that circle.
    ["var(--loop, #a00)", "--loop: var(--loop);"],
    ["var(--red, #a00)", "--red: var(--rouge); --rouge: var(--red, blurple);"],
    ["var(--red)", "--red: var(--loop, #a00); --loop: var(--loop, blurple);"],
    ["var(--red, #a00)", "--red: var(--unset, initial);"],
    // A fallback which isn't used closes no circle.
    ["var(--red)", "--red: var(--rouge, var(--red)); --rouge: #a00;"],
  ];
  await Promise.all(
    sound.map(async ([value, properties]) => {
      assert.deepEqual(await mistakesIn(t, withRed(value, properties)), [], value);
    }),
  );
});

test("a terminal colour given as a var() is a mistake when it resolves to one the terminal can't read", async (t) => {
  const broken: [value: string, properties: string, resolved: string][] = [
    [
      "var(--mix)",
      "--mix: var(--educates-color-accent-soft); --educates-color-accent-soft: color-mix(in srgb, #fff 20%, #000);",
      "resolves to color-mix(in srgb, #fff 20%, #000), and that isn't a colour",
    ],
    ["color-mix(in srgb, var(--red) 50%, #fff)", "--red: #a00;", "resolves to color-mix(in srgb, #a00 50%, #fff), and that isn't a colour"],
    ["var(--red)", "--red: rgb(1 2 3 / 50%);", "resolves to rgb(1 2 3 / 50%), and that isn't a colour"],
    ["rgb(var(--red))", "--red: 1, 2;", "resolves to rgb(1, 2), and that isn't a colour"],
    ["var(--unset, blurple)", "", "resolves to blurple, and that isn't a colour"],
    // The mark makes it no reference.
    ["#var(--red)", "--red: a00;", "resolves to #var(--red), and that isn't a colour"],
    ["var(--unset)", "", "resolves to nothing, since --unset isn't set"],
    ["var(--red)", "--red: var(--unset);", "resolves to nothing, since --unset isn't set"],
    ["var(--red)", "--red: initial;", "resolves to nothing, since --red isn't set"],
    ["var(--red)", "--red: ;", "resolves to nothing"],
    ["var(--unset, initial)", "", "resolves to nothing, since --educates-terminal-red is initial"],
    // One of a circle of references has none, whatever fallbacks these have.
    ["var(--red)", "--red: var(--rouge); --rouge: var(--red, #a00);", "resolves to nothing, since --red refers to itself"],
    ["var(--red)", "--red: var(--unset, var(--red, #a00));", "resolves to nothing, since --red refers to itself"],
    [
      "var(--red)",
      "--red: var(--rouge, #a00); --rouge: var(--rosso, #a00); --rosso: rgb(var(--rouge), var(--red));",
      "resolves to nothing, since --red refers to itself",
    ],
    ["var(--loop, blurple)", "--loop: var(--loop);", "resolves to blurple, and that isn't a colour"],
  ];
  await Promise.all(
    broken.map(async ([value, properties, resolved]) => {
      const mistakes = await mistakesIn(t, withRed(value, properties));
      assert.deepEqual(
        mistakes.map(({ message }) => message.replace(/, such as .*/, "").replace(" written as the terminals need it", "")),
        ["light", "dark"].map((mode) => `--educates-terminal-red is ${value}, which in ${mode} mode ${resolved}`),
        value,
      );
      assert.deepEqual(places(mistakes), ["terminal-value workshop-dashboard.css:7", "terminal-value workshop-dashboard.css:13"]);
    }),
  );
});

test("a var() is judged in each mode the Theme offers, by the value the page has in it", async (t) => {
  const red = "--educates-terminal-red: var(--red);";
  const mix = "--red: color-mix(in srgb, red, white);";
  // The files with these declarations for the dashboard, in a Theme of the modes.
  const found = async (modes: string, light: string, dark: string) => {
    const files = withDashboardTokens([light], [dark]);
    const declared = Object.entries(files).map(([name, css]) => [name, css.replace("light dark", modes)]);
    const mistakes = await mistakesIn(t, Object.fromEntries(declared));
    return mistakes.map(({ rule, line, message }) => `${rule} ${line} ${/in ([a-z ]+) mode/.exec(message)?.[1] ?? ""}`);
  };
  // The dark value of the token takes the place of the light one.
  assert.deepEqual(await found("light dark", `${red} --red: #a00;`, "--educates-terminal-red: #f99;"), []);
  assert.deepEqual(await found("light dark", `${red} --red: #a00;`, `${mix} --educates-terminal-red: #f99;`), []);
  assert.deepEqual(await found("light dark", `${red} --red: #a00;`, `${red} ${mix}`), ["terminal-value 13 dark"]);
  assert.deepEqual(await found("light dark", `${red} ${mix}`, `${red} --red: #f99;`), ["terminal-value 7 light"]);
  assert.deepEqual(await found("light", `${red} --red: #a00;`, mix), []);
  assert.deepEqual(await found("light", `${red} --red: #a00;`, `${red} ${mix}`), []);
  assert.deepEqual(await found("dark", `${red} ${mix}`, "--red: #f99;"), []);
  assert.deepEqual(await found("dark", `${red} --red: #a00;`, mix), ["terminal-value 7 dark"]);
  // The font size needs no dark value, so one declaration can hold in both.
  assert.deepEqual(await found("light dark", "--educates-terminal-font-size: var(--size);", ""), [
    "terminal-value 7 light and dark",
  ]);
});

test("a var() in a rule which applies at times, or to a part of the page, is judged where it applies", async (t) => {
  const dashboard = async (css: string) =>
    places(await mistakesIn(t, { ...withModes(undefined), "workshop-dashboard.css": css }));
  const red = "--educates-terminal-red: var(--red);";
  for (const sound of [
    `@media (min-width: 60em) { :root { --red: #a00; } :root { ${red} } }`,
    `@supports (color: red) { :root { --red: #a00; } @media print { :root { ${red} } } }`,
    `:root { --red: #a00; } @media print { :root { ${red} } }`,
    `.terminal { --red: #a00; ${red} }`,
    // It holds for no part of the page.
    `:root { ${red} --educates-terminal-red: #a00; }`,
  ]) {
    assert.deepEqual(await dashboard(sound), [], sound);
  }
  for (const broken of [
    `:root { ${red} } @media print { :root { --red: #a00; } }`,
    `@media print { :root { ${red} } } @media screen { :root { --red: #a00; } }`,
    `:root { --red: #a00; } @media print { :root { ${red} --red: color-mix(in srgb, red, white); } }`,
    `.terminal { ${red} } .card { --red: #a00; }`,
  ]) {
    assert.deepEqual(await dashboard(broken), ["terminal-value workshop-dashboard.css:1"], broken);
  }
});

test("a var() is judged by what the dashboard has, whichever stylesheet it is in", async (t) => {
  const own = ":root { --blue: #00a; }\n";
  const shared = '@import "tokens.css";\n';
  const files = (dashboard: string, others: string) => ({
    "training-portal.css": others,
    "workshop-dashboard.css": dashboard,
    "workshop-instructions.css": others,
    "tokens.css": ":root {\n  --educates-terminal-blue: var(--blue); }\n",
  });
  assert.deepEqual(await mistakesIn(t, files(shared + own, shared)), []);
  assert.deepEqual(places(await mistakesIn(t, files(shared, shared + own))), ["terminal-value tokens.css:2"]);
  // Only the instructions have this one of Educates' own.
  const code = { ...withModes(undefined), "workshop-dashboard.css": ":root { --educates-terminal-blue: var(--educates-code-ink); }" };
  const [mistake, ...rest] = await mistakesIn(t, code);
  assert.match(mistake.message, /resolves to nothing, since --educates-code-ink isn't set/);
  assert.deepEqual(rest, []);
  // A stylesheet the dashboard doesn't load can hold what its own values need.
  const portal = (css: string) => mistakesIn(t, { ...withModes(undefined), "training-portal.css": css });
  assert.deepEqual(await portal(":root { --educates-terminal-blue: var(--blue); --blue: #00a; }"), []);
  assert.deepEqual(places(await portal(":root { --educates-terminal-blue: var(--blue); }")), [
    "terminal-value training-portal.css:1",
  ]);
});

test("a terminal font size which isn't in pixels is a mistake", async (t) => {
  const mistakes = await mistakesIn(
    t,
    withDashboardTokens(
      ["1rem", "14", "0px", "calc(14px + 1px)", "14px", "13.5PX", ""].map(
        (value) => `--educates-terminal-font-size: ${value};`,
      ),
      [],
    ),
  );
  assert.deepEqual(places(mistakes), [
    "terminal-value workshop-dashboard.css:7",
    "terminal-value workshop-dashboard.css:8",
    "terminal-value workshop-dashboard.css:9",
    "terminal-value workshop-dashboard.css:10",
  ]);
  assert.match(mistakes[0].message, /--educates-terminal-font-size\b.*1rem.*14px/);
});

test("a terminal font size given as a var() is judged by what it resolves to", async (t) => {
  const size = (value: string) =>
    mistakesIn(t, withDashboardTokens([`--educates-terminal-font-size: var(--size); --size: ${value};`], []));
  assert.deepEqual(await size("14px"), []);
  const [mistake, ...rest] = await size("1rem");
  assert.match(mistake.message, /--educates-terminal-font-size is var\(--size\), which .* resolves to 1rem, .*14px/);
  assert.deepEqual(rest, []);
});

// The sound Theme with the modes it declares, in each of its stylesheets,
// replaced by others, or by no declaration.
function withModes(modes: string | undefined): Record<string, string> {
  return Object.fromEntries(
    Object.entries(soundTheme).map(([name, css]) => [
      name,
      css.replace("  --educates-color-modes: light dark;\n", modes ? `  --educates-color-modes: ${modes};\n` : ""),
    ]),
  );
}

test("a value which web browsers ignore is a mistake for the terminals, and no dark value of a colour", async (t) => {
  // The terminals' own, and one of another token, in the rule for dark mode.
  const broken = ["#a00 !imp", "var(--educates-color-ink) !imp", "var(educates-color-ink)", "#a00)", 'var(--unset, "#a00\n  )'];
  await Promise.all(
    broken.map(async (value) => {
      const light = ["--educates-terminal-red: #a00;", "--educates-color-header: #2f4f4f;"];
      const ofTerminals = await mistakesIn(t, withDashboardTokens(light, [`--educates-terminal-red: ${value};`, "--educates-color-header: #ddd;"]));
      assert.deepEqual(places(ofTerminals), ["missing-dark workshop-dashboard.css:7", "terminal-value workshop-dashboard.css:14"], value);
      assert.match(ofTerminals[1].message, /^--educates-terminal-red is .*, which isn't a colour written as the terminals need it/);
      const ofOthers = await mistakesIn(t, withDashboardTokens(light, ["--educates-terminal-red: #f99;", `--educates-color-header: ${value};`]));
      assert.deepEqual(places(ofOthers), ["missing-dark workshop-dashboard.css:8"], value);
    }),
  );
});

const lightOnlyTokens = `
:root {
  --educates-color-header: #2f4f4f;
  --educates-code-block-background: #eee;
}
`;

test("a light colour with no dark value is a mistake in a Theme which offers both modes", async (t) => {
  for (const modes of ["light dark", "dark light", '"light dark"', "light, dark"]) {
    const files = withModes(modes);
    files["workshop-instructions.css"] += lightOnlyTokens;
    const mistakes = await mistakesIn(t, files);
    assert.deepEqual(
      places(mistakes),
      ["missing-dark workshop-instructions.css:13", "missing-dark workshop-instructions.css:14"],
      modes,
    );
    assert.match(mistakes[0].message, /--educates-color-header\b.*\bdark\b/);
    assert.match(mistakes[1].message, /--educates-code-block-background\b.*\bdark\b/);
  }
});

test("a Theme which offers one mode needs no dark values beside its light ones", async (t) => {
  for (const modes of ["light", "dark", undefined]) {
    const files = withModes(modes);
    files["workshop-instructions.css"] += lightOnlyTokens;
    assert.deepEqual(await mistakesIn(t, files), [], modes);
  }
});

test("each page needs the dark value in the stylesheet it loads", async (t) => {
  const accent = "  --educates-color-accent: #d2875f;\n";
  const mistakes = await mistakesIn(t, {
    ...soundTheme,
    "training-portal.css": soundTheme["training-portal.css"].replace(accent, ""),
  });
  assert.deepEqual(places(mistakes), ["missing-dark training-portal.css:3"]);
});

test("fonts, corner radii and the terminal's font size need no dark value", async (t) => {
  assert.deepEqual(
    await mistakesIn(
      t,
      withDashboardTokens(
        [
          '--educates-font-sans: "Noto Sans", sans-serif;',
          "--educates-font-heading: var(--educates-font-sans);",
          "--educates-radius-card: 0;",
          "--educates-radius-control: 2px;",
          "--educates-terminal-font-size: 14px;",
        ],
        [],
      ),
    ),
    [],
  );
});

test("a dark value counts however the rule for dark mode is written", async (t) => {
  const written = {
    "single quotes": "[data-bs-theme='dark'] { --educates-color-header: #123; }",
    "no quotes, minified": "[data-bs-theme=dark]{--educates-color-header:#123}",
    "the root element named": ':root[data-bs-theme="dark"] { --educates-color-header: #123; }',
    "one of several selectors": '.example,\n[data-bs-theme="dark"] { --educates-color-header: #123; }',
    "a nested rule": ':root { &[data-bs-theme="dark"] { --educates-color-header: #123; } }',
    important: '[data-bs-theme="dark"] { --educates-color-header: #123 !important }',
  };
  for (const [name, rule] of Object.entries(written)) {
    const css = `${soundTheme["training-portal.css"]}:root { --educates-color-header: #2f4f4f; }\n${rule}\n`;
    assert.deepEqual(await mistakesIn(t, { ...soundTheme, "training-portal.css": css }), [], name);
  }
});

test("a rule for part of a page, or for some of the time, gives neither a light nor a dark value", async (t) => {
  const css = `${soundTheme["training-portal.css"]}
.navbar { --educates-color-header: #2f4f4f; }
[data-bs-theme="light"] { --educates-color-header: #2f4f4f; }
@media print { :root { --educates-color-ink: #000; } }
:root, [data-bs-theme="light"] { --educates-color-line: #ccc; }
[data-bs-theme="dark"] .navbar { --educates-color-line: #333; }
:root [data-bs-theme="dark"] { --educates-color-line: #333; }
@media (prefers-color-scheme: dark) { [data-bs-theme="dark"] { --educates-color-line: #333; } }
`;
  const mistakes = await mistakesIn(t, { ...soundTheme, "training-portal.css": css });
  assert.deepEqual(places(mistakes), ["missing-dark training-portal.css:13"]);
});

test("a stylesheet without the modes the others declare is a mistake", async (t) => {
  const mistakes = await mistakesIn(t, {
    ...soundTheme,
    "workshop-instructions.css": withModes(undefined)["workshop-instructions.css"],
  });
  assert.deepEqual(places(mistakes), ["color-modes workshop-instructions.css:-"]);
  assert.match(mistakes[0].message, /--educates-color-modes\b.*\blight dark\b/);
});

test("a stylesheet left out or empty is a mistake once the others declare the modes", async (t) => {
  const { "training-portal.css": _, ...leftOut } = soundTheme;
  for (const files of [leftOut, { ...leftOut, "training-portal.css": "" }]) {
    assert.deepEqual(places(await mistakesIn(t, files)), ["color-modes training-portal.css:-"]);
  }
});

test("a stylesheet which declares other modes than the rest is a mistake", async (t) => {
  for (const modes of ["light", "dark"]) {
    const mistakes = await mistakesIn(t, {
      ...soundTheme,
      "workshop-dashboard.css": withModes(modes)["workshop-dashboard.css"],
    });
    assert.deepEqual(places(mistakes), ["color-modes workshop-dashboard.css:4"], modes);
    assert.match(mistakes[0].message, /\blight dark\b/);
  }
});

test("the same modes written in another way agree", async (t) => {
  assert.deepEqual(
    await mistakesIn(t, {
      ...soundTheme,
      "workshop-dashboard.css": withModes('"dark light"')["workshop-dashboard.css"],
    }),
    [],
  );
});

test("an @import which follows another rule is a mistake", async (t) => {
  const css = `@charset "utf-8";
/* The fonts. */
@import url("fonts.css");
@layer base;
@import 'fonts.css' screen;

${soundTheme["training-portal.css"]}
@import url(fonts.css);
@media print { @import "fonts.css"; }
`;
  const mistakes = await mistakesIn(t, { ...soundTheme, "training-portal.css": css, "fonts.css": "" });
  assert.deepEqual(places(mistakes), ["late-import training-portal.css:16", "late-import training-portal.css:17"]);
  assert.match(mistakes[0].message, /fonts\.css/);
});

test("tokens and modes in a stylesheet each page imports count as the page's own", async (t) => {
  const tokens = soundTheme["training-portal.css"];
  const shared = {
    "training-portal.css": '@import "tokens.css";\n',
    "workshop-dashboard.css": "@import url(./tokens.css);\n",
    "workshop-instructions.css": '@import url("tokens.css?v=2");\n',
  };
  assert.deepEqual(await mistakesIn(t, { ...shared, "tokens.css": tokens }), []);
  const mistakes = await mistakesIn(t, { ...shared, "tokens.css": tokens.replace("accent: #d2875f", "header: #123") });
  assert.deepEqual(places(mistakes), ["missing-dark tokens.css:3"]);
});

// Every file the themes page of the user docs lists.
const listedFiles = [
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

test("a Theme may hold every file the themes page lists, each of them empty", async (t) => {
  assert.deepEqual(await mistakesIn(t, Object.fromEntries(listedFiles.map((name) => [name, ""]))), []);
});

test("an icon of the browser tab isn't stray, whichever format it has", async (t) => {
  const icons = { "favicon.ico": "", "favicon.png": "", "favicon.svg": "<svg/>" };
  assert.deepEqual(await mistakesIn(t, { ...soundTheme, ...icons }), []);
  const mistakes = await mistakesIn(t, { ...soundTheme, "favicon.gif": "" });
  assert.deepEqual(places(mistakes), ["stray-file favicon.gif:-"]);
});

test("a Theme may leave out any file when it declares no modes", async (t) => {
  assert.deepEqual(
    await mistakesIn(t, { "workshop-dashboard.css": ":root { --educates-color-header: #2f4f4f; }\n" }),
    [],
  );
});

test("a file the Theme never refers to is a mistake", async (t) => {
  const mistakes = await mistakesIn(t, {
    ...soundTheme,
    "README.md": "The Theme, whose logo is logo.svg.\n",
    "logo.svg": "<svg/>",
    "old-fonts.css": '@font-face { font-family: "Old Sans"; src: url("old-sans.woff2"); }\n',
    "old-sans.woff2": "",
    "training-portal.css": `${soundTheme["training-portal.css"]}
/* .navbar { background-image: url("logo.svg"); } */
.navbar { background-image: url("https://www.example.com/logo.svg"); }
.navbar::after { content: "logo.svg"; }
`,
  });
  assert.deepEqual(places(mistakes), [
    "stray-file README.md:-",
    "stray-file logo.svg:-",
    "stray-file old-fonts.css:-",
    "stray-file old-sans.woff2:-",
  ]);
});

test("a font, an image or a font stylesheet the Theme refers to isn't stray", async (t) => {
  const mistakes = await mistakesIn(t, {
    ...soundTheme,
    "workshop-dashboard.css": `@import url("fonts.css");\n\n${soundTheme["workshop-dashboard.css"]}
.a { background-image: url(unquoted.svg); }
.b { background: #fff url( 'quoted.svg#mark' ) no-repeat; }
.c { background-image: image-set("small.png" 1x, url("/static/theme/large.png") 2x); }
.d { cursor: url("data:image/svg+xml;utf8,<svg/>"), auto; }
.e { background-image: url("/workshop/content/static/theme/wide.png"); }
`,
    "fonts.css": `@font-face {
  font-family: "Example Sans";
  src: url("example-sans.woff2") format("woff2"), url("example-sans.woff?v=1") format("woff");
}
`,
    "example-sans.woff2": "",
    "example-sans.woff": "",
    "unquoted.svg": "",
    "quoted.svg": "",
    "small.png": "",
    "large.png": "",
    "wide.png": "",
    "training-portal.html": '<link rel="icon" href="/static/workshops/theme/favicon.png">\n',
    "favicon.png": "",
    "workshop-dashboard.js": 'const badge = "/static/theme/badge.svg";\n',
    "badge.svg": "",
  });
  assert.deepEqual(mistakes, []);
});

test("what a Secret made from the directory leaves out is a mistake", async (t) => {
  const mistakes = await mistakesIn(t, {
    ...soundTheme,
    "training-portal.css": `${soundTheme["training-portal.css"]}.navbar { background: url("images/logo.svg"); }\n`,
    "images/logo.svg": "<svg/>",
  });
  assert.deepEqual(places(mistakes), ["stray-file images:-"]);
  assert.match(mistakes[0].message, /Secret/);
});

test("files over 1 MiB together are a mistake", async (t) => {
  const files = { ...soundTheme, "training-portal.html": '<img src="/static/workshops/theme/logo.png">' };
  const used = Object.values(files).join("").length;
  const withLogo = (size: number) => ({ ...files, "logo.png": Buffer.alloc(size - used) });
  assert.deepEqual(await mistakesIn(t, withLogo(1024 * 1024)), []);
  const mistakes = await mistakesIn(t, withLogo(1024 * 1024 + 1));
  assert.deepEqual(places(mistakes), ["too-big -:-"]);
  assert.match(mistakes[0].message, /1 MiB/);
});

test("Educates' own default Theme passes", async () => {
  const run = await themeTuner(
    "check",
    join(checkout, "installer/charts/educates-training-platform/charts/session-manager/files/default-website-theme"),
  );
  assert.equal(run.code, 0, run.stdout + run.stderr);
});

test("mistakes of several kinds come in the order of their files and lines", async (t) => {
  const mistakes = await mistakesIn(t, {
    ...withDashboardTokens(["--educates-terminal-red: tomatoe;", "--educates-terminal-gren: #0f0;"], []),
    "notes.txt": "",
    "training-portal.css": `${soundTheme["training-portal.css"]}@import "fonts.css";\n`,
    "fonts.css": "",
  });
  assert.deepEqual(places(mistakes), [
    "stray-file notes.txt:-",
    "late-import training-portal.css:9",
    "terminal-value workshop-dashboard.css:7",
    "missing-dark workshop-dashboard.css:7",
    "unknown-token workshop-dashboard.css:8",
  ]);
});

test("the tokens are those of the checkout, so one added to Educates is known", async (t) => {
  const checkout = await temporaryCheckout(t, {
    dashboard: (css) =>
      `${css}:root { --educates-tab-ink: var(--educates-color-ink); --educates-tab-width: 1px; }\n`,
    terminalTokens: (source) =>
      source.replace(
        '["red", "--educates-terminal-red"],',
        '["red", "--educates-terminal-red"],\n    ["selectionForeground", "--educates-terminal-selection-foreground"],',
      ),
  });
  const added = [
    "--educates-tab-ink: #123;",
    "--educates-tab-width: 2px;",
    "--educates-terminal-selection-foreground: blurple;",
  ];
  const dark = ["--educates-terminal-selection-foreground: #fff;"];
  const theme = await temporaryDirectory(t, withDashboardTokens(added, dark));

  const own = await themeTuner("check", "--json", theme);
  assert.deepEqual(places(JSON.parse(own.stdout).mistakes), [
    "unknown-token workshop-dashboard.css:7",
    "unknown-token workshop-dashboard.css:8",
    "unknown-token workshop-dashboard.css:9",
    "unknown-token workshop-dashboard.css:15",
  ]);

  const other = await themeTuner("check", "--json", "--checkout", checkout, theme);
  assert.deepEqual(places(JSON.parse(other.stdout).mistakes), [
    "missing-dark workshop-dashboard.css:7",
    "terminal-value workshop-dashboard.css:9",
  ]);
});

test("a checkout which isn't one is misuse", async (t) => {
  const theme = await temporaryDirectory(t, soundTheme);
  const run = await themeTuner("check", "--checkout", theme, theme);
  assert.equal(run.code, 2);
  assert.ok(run.stderr.includes(theme));
  assert.match(run.stderr, /^Usage: theme-tuner\.ts check /m);
});

test("a checkout whose terminal tokens can't be read fails, rather than passing the Theme", async (t) => {
  const checkout = await temporaryCheckout(t, { terminalTokens: () => "export {}\n" });
  const run = await themeTuner("check", "--checkout", checkout, await temporaryDirectory(t, soundTheme));
  assert.equal(run.code, 1);
  assert.equal(run.stdout, "");
  assert.match(run.stderr, /terminal-theme\.ts/);
  assert.doesNotMatch(run.stderr, /Usage:/);
});

test("a stylesheet is read as a web browser reads it", async (t) => {
  const css = soundTheme["training-portal.css"];
  const misspelt = "--educates-color-acent: red;";
  const written: Record<string, [css: string, line: number]> = {
    "a byte order mark": [`\uFEFF${css}.a { ${misspelt} }`, 9],
    "carriage returns": [`${css}.a {\n  ${misspelt}\n}`.replaceAll("\n", "\r\n"), 10],
    "text beyond ASCII": [`/* à la française ☕ */\n${css}.caf\u00e9::before { content: "→\u00a0"; ${misspelt} }`, 10],
    "a comment or a string holding braces": [`${css}/* } { */ .a::before { content: "}\\"{"; ${misspelt} }`, 9],
    "an address holding a semicolon": [`${css}.a { background: url(data:image/png;base64,iVBO=); ${misspelt} }`, 9],
    "a value holding braces": [`${css}.a { --example: { a: b; c: d }; ${misspelt} }`, 9],
    "a nested rule before it": [`${css}.a { &:hover { color: red }\n${misspelt} }`, 10],
    "no last brace": [`${css}.a {\n\n${misspelt}`, 11],
  };
  for (const [name, [text, line]] of Object.entries(written)) {
    const mistakes = await mistakesIn(t, { ...soundTheme, "training-portal.css": text });
    assert.deepEqual(places(mistakes), [`unknown-token training-portal.css:${line}`], name);
  }
});
