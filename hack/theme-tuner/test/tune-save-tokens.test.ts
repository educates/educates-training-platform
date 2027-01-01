import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { test } from "node:test";
import { checkout, temporaryDirectory, themeTuner } from "./command-line.ts";
import { askForDiff, save, saveTo, type Files } from "./saving.ts";
import { openTuner } from "./tuner.ts";

const dashboard = "workshop-dashboard.css";
const instructions = "workshop-instructions.css";
const portal = "training-portal.css";

// The three stylesheets of a Theme, each with its declarations for the two
// modes, one to a line.
function sheet(light: string[], dark: string[] = []): string {
  const rule = (selector: string, lines: string[]) => `${selector} {\n${lines.map((line) => `  ${line};\n`).join("")}}\n`;
  return [rule(":root", light), ...(dark.length > 0 ? [rule('[data-bs-theme="dark"]', dark)] : [])].join("\n");
}
const everywhere = (text: string): Files => ({ [dashboard]: text, [instructions]: text, [portal]: text });
const both = "--educates-color-modes: light dark";

test("a role token goes to all three stylesheets, a component token to two and a terminal token to one", async (t) => {
  const { after } = await save(t, everywhere(sheet(["--educates-color-modes: light"])), {
    tokens: {
      "--educates-color-surface": { light: "#fdf6e3" },
      "--educates-code-background": { light: "#fffbe6" },
      "--educates-terminal-red": { light: "#dc322f" },
    },
  });
  const modes = "--educates-color-modes: light";
  const [role, component, terminal] = [
    "--educates-color-surface: #fdf6e3",
    "--educates-code-background: #fffbe6",
    "--educates-terminal-red: #dc322f",
  ];
  assert.equal(after[dashboard], sheet([modes, role, terminal, component]));
  assert.equal(after[instructions], sheet([modes, role, component]));
  assert.equal(after[portal], sheet([modes, role]));
});

test("a Theme without stylesheets is given them, and no other file", async (t) => {
  const { after } = await save(t, {}, {
    modes: ["light", "dark"],
    tokens: { "--educates-color-surface": { light: "#fdf6e3", dark: "#002b36" } },
  });
  assert.deepEqual(after, everywhere(sheet([both, "--educates-color-surface: #fdf6e3"], ["--educates-color-surface: #002b36"])));
});

test("a stylesheet which would hold nothing isn't made", async (t) => {
  const { after } = await save(t, {}, { tokens: { "--educates-terminal-red": { light: "#dc322f" } } });
  assert.deepEqual(after, { [dashboard]: sheet(["--educates-terminal-red: #dc322f"]) });
});

test("a light colour set alone has Educates' own dark value written beside it", async (t) => {
  const { after } = await save(t, everywhere(sheet([both])), {
    tokens: { "--educates-color-background": { light: "#fdf6e3" } },
  });
  assert.deepEqual(
    after,
    everywhere(sheet([both, "--educates-color-background: #fdf6e3"], ["--educates-color-background: #0d1117"])),
  );
});

test("it has one even when the light value is the same", async (t) => {
  const { after } = await save(t, everywhere(sheet([both])), {
    tokens: { "--educates-color-background": { light: "#0d1117" } },
  });
  assert.match(after[portal], /\[data-bs-theme="dark"\] \{\n {2}--educates-color-background: #0d1117;/);
});

test("a light colour of a Theme with one mode, and one with a dark value, have none written", async (t) => {
  const one = await save(t, everywhere(sheet(["--mine: 1px"])), {
    tokens: { "--educates-color-background": { light: "#fdf6e3" } },
  });
  assert.equal(one.after[portal], sheet(["--mine: 1px", "--educates-color-background: #fdf6e3"]));
  const has = everywhere(sheet([both, "--educates-color-background: #eee"], ["--educates-color-background: #111"]));
  const two = await save(t, has, { tokens: { "--educates-color-background": { light: "#fdf6e3" } } });
  assert.equal(two.after[portal], has[portal].replace("#eee", "#fdf6e3"));
});

test("a font or a length has one value for both modes", async (t) => {
  const { after } = await save(t, everywhere(sheet([both])), {
    tokens: { "--educates-font-sans": { light: '"Open Sans", sans-serif' }, "--educates-radius-card": { light: "0" } },
  });
  assert.equal(after[portal], sheet([both, '--educates-font-sans: "Open Sans", sans-serif', "--educates-radius-card: 0"]));
});

test("the accents are saved with their triplets in each mode, beside them", async (t) => {
  const { after } = await save(t, everywhere(sheet([both, "--mine: 1px"])), {
    tokens: {
      "--educates-color-accent": { light: "#a0522d", dark: "sienna" },
      "--educates-color-accent-strong": { light: "color-mix(in srgb, var(--educates-color-accent) 50%, black)" },
    },
  });
  assert.equal(
    after[instructions],
    sheet(
      [
        both,
        "--mine: 1px",
        "--educates-color-accent: #a0522d",
        "--bs-primary-rgb: 160, 82, 45",
        "--educates-color-accent-strong: color-mix(in srgb, var(--educates-color-accent) 50%, black)",
        "--bs-link-color-rgb: 80, 41, 23",
      ],
      [
        "--educates-color-accent: sienna",
        "--bs-primary-rgb: 160, 82, 45",
        "--educates-color-accent-strong: rgb(var(--bs-link-color-rgb))",
        "--bs-link-color-rgb: 110,168,254",
      ],
    ),
  );
});

test("a triplet is written after its token, and one that is there is changed", async (t) => {
  const { after } = await save(
    t,
    {
      ...everywhere(sheet(["--educates-color-accent: teal", "--mine: 1px"])),
      [portal]: sheet(["--bs-primary-rgb: 0, 128, 128", "--educates-color-accent: teal", "--mine: 1px"]),
    },
    { tokens: { "--educates-color-accent": { light: "#a0522d" } } },
  );
  assert.equal(after[dashboard], sheet(["--educates-color-accent: #a0522d", "--bs-primary-rgb: 160, 82, 45", "--mine: 1px"]));
  assert.equal(after[portal], sheet(["--bs-primary-rgb: 160, 82, 45", "--educates-color-accent: #a0522d", "--mine: 1px"]));
});

const accents = ["--educates-color-accent: #0f766e", "--educates-color-accent: #2dd4bf"] as const;

test("an accent which is changed in one mode has the triplet of its colour in the other mode too", async (t) => {
  const files = everywhere(sheet([both, accents[0]], [accents[1]]));
  const light = await save(t, files, { tokens: { "--educates-color-accent": { light: "#a0522d" } } });
  assert.deepEqual(
    light.after,
    everywhere(
      sheet(
        [both, "--educates-color-accent: #a0522d", "--bs-primary-rgb: 160, 82, 45"],
        [accents[1], "--bs-primary-rgb: 45, 212, 191"],
      ),
    ),
  );
  const dark = await save(t, files, { tokens: { "--educates-color-accent": { dark: null } } });
  assert.deepEqual(
    dark.after,
    everywhere(
      sheet(
        [both, accents[0], "--bs-primary-rgb: 15, 118, 110"],
        ["--educates-color-accent: rgb(var(--bs-primary-rgb))", "--bs-primary-rgb: 13,110,253"],
      ),
    ),
  );
});

test("the triplets follow accents which are another colour through another token", async (t) => {
  const theme = (header: string[], primary: string[], link: string[]) => {
    const rule = (mode: 0 | 1) => [
      `--educates-color-header: ${header[mode]}`,
      "--educates-color-accent: var(--educates-color-header)",
      `--bs-primary-rgb: ${primary[mode]}`,
      "--educates-color-accent-strong: color-mix(in srgb, var(--educates-color-accent) 80%, black)",
      `--bs-link-color-rgb: ${link[mode]}`,
    ];
    return everywhere(sheet([both, ...rule(0)], rule(1)));
  };
  const before = theme(["#0f766e", "#2dd4bf"], ["15, 118, 110", "45, 212, 191"], ["12, 94, 88", "36, 170, 153"]);
  const { after } = await save(t, before, { tokens: { "--educates-color-header": { light: "#a0522d" } } });
  assert.deepEqual(after, theme(["#a0522d", "#2dd4bf"], ["160, 82, 45", "45, 212, 191"], ["128, 66, 36", "36, 170, 153"]));
});

test("an accent which takes its colour from the other's triplet follows it", async (t) => {
  const strong = "--educates-color-accent-strong: rgb(var(--bs-primary-rgb))";
  const { after } = await save(t, everywhere(sheet([strong])), {
    tokens: { "--educates-color-accent": { light: "#a0522d" } },
  });
  const accent = ["--educates-color-accent: #a0522d", "--bs-primary-rgb: 160, 82, 45"];
  assert.deepEqual(after, everywhere(sheet([strong, "--bs-link-color-rgb: 160, 82, 45", ...accent])));
});

test("a triplet which is apart from its accent is left so by a save which changes neither", async (t) => {
  const files = everywhere(sheet([both, accents[0], "--bs-primary-rgb: 1, 2, 3"], [accents[1]]));
  const { after } = await save(t, files, { tokens: { "--educates-color-header": { light: "#102030", dark: "#102030" } } });
  const header = "--educates-color-header: #102030";
  assert.deepEqual(after, everywhere(sheet([both, accents[0], "--bs-primary-rgb: 1, 2, 3", header], [accents[1], header])));
});

test("a token put back to Educates' own is taken out, with its triplet", async (t) => {
  const files = everywhere(
    sheet(
      [both, "--educates-color-accent: #a0522d", "--bs-primary-rgb: 160, 82, 45", "--mine: 1px"],
      ["--educates-color-accent: #d2875f", "--bs-primary-rgb: 210, 135, 95"],
    ),
  );
  const { after, tuner } = await save(t, files, { tokens: { "--educates-color-accent": { light: null, dark: null } } });
  assert.deepEqual(after, everywhere(`:root {\n  ${both};\n  --mine: 1px;\n}\n\n[data-bs-theme="dark"] {\n}\n`));
  const { pages } = JSON.parse((await tuner.ask("/api/tokens")).text);
  assert.equal(pages.portal.values.dark["--educates-color-accent"].by, "educates");
});

test("a dark value put back is Educates' own, which is written out beside a light one", async (t) => {
  const files = everywhere(sheet([both, "--educates-color-background: #fdf6e3"], ["--educates-color-background: #002b36"]));
  const { after } = await save(t, files, { tokens: { "--educates-color-background": { dark: null } } });
  assert.equal(
    after[dashboard],
    `:root {\n  ${both};\n  --educates-color-background: #fdf6e3;\n}\n\n[data-bs-theme="dark"] {\n  --educates-color-background: #0d1117;\n}\n`,
  );
});

test("a dark value put back beside a light one is changed where it stands", async (t) => {
  const theme = (dark: string) =>
    `:root {\n  ${both};\n  --educates-color-surface: #fff;\n}\n\n[data-bs-theme="dark"] {\n  /* Surface. */\n  --educates-color-surface: ${dark};\n  /* Mine. */\n  --mine: 1px;\n}\n`;
  const changes = { tokens: { "--educates-color-surface": { dark: null } } };
  const { tuner, directory, after } = await save(t, everywhere(theme("navy")), changes);
  assert.equal(after[portal], theme("#1c1c1c"));
  // It is Educates' own already, so there is nothing to write.
  assert.deepEqual((await saveTo(tuner, directory, changes)).diff.files, []);
  const { after: again } = await saveTo(tuner, directory, {
    tokens: { "--educates-color-surface": { light: "#eee", dark: null } },
  });
  assert.equal(again[portal], theme("#1c1c1c").replace("#fff", "#eee"));
});

test("a light value put back gives no stylesheet the dark one of another", async (t) => {
  const files = {
    ...everywhere(sheet([both])),
    [dashboard]: sheet([both, "--educates-color-surface: #eee"], ["--educates-color-surface: navy"]),
  };
  const { after } = await save(t, files, { tokens: { "--educates-color-surface": { light: null } } });
  assert.equal(after[portal], files[portal]);
  assert.equal(after[dashboard], sheet([both], ["--educates-color-surface: navy"]));
});

test("a dark value which a later light one hides is the Theme's own", async (t) => {
  // Of two rules which are as specific, the later one wins.
  const rules = (light: string) =>
    `[data-bs-theme="dark"] {\n  --educates-color-surface: navy;\n}\n\n:root {\n  ${light}\n}\n`;
  const one = rules("--educates-color-modes: light; --educates-color-surface: #eee;");
  const switched = await save(t, everywhere(one), { modes: ["light", "dark"] });
  assert.equal(switched.after[portal], one.replace("light;", "light dark;"));
  const { after } = await save(t, everywhere(rules(`${both}; --educates-color-surface: #eee;`)), {
    tokens: { "--educates-color-surface": { light: "#ddd" } },
  });
  assert.equal(
    after[portal],
    `${rules(`${both}; --educates-color-surface: #ddd;`)}\n[data-bs-theme="dark"] {\n  --educates-color-surface: navy;\n}\n`,
  );
});

test("a triplet with other spaces keeps them, and a font which differs in its spaces is saved", async (t) => {
  const theme = (accent: string, font: string) =>
    everywhere(sheet([`--educates-color-accent: ${accent}`, "--bs-primary-rgb: 160,82,45", `--educates-font-sans: ${font}`]));
  const { after } = await save(t, theme("rgb(160 82 45)", '"One, Two"'), {
    tokens: { "--educates-color-accent": { light: "#a0522d" }, "--educates-font-sans": { light: '"One,Two"' } },
  });
  assert.equal(after[portal], theme("#a0522d", '"One,Two"')[portal]);
});

test("a Theme for dark mode alone has Educates' own dark value for an imported token which is put back", async (t) => {
  const files = {
    [dashboard]: '@import url("tokens.css");\n:root {\n  --educates-color-modes: dark;\n}\n',
    "tokens.css": ":root { --educates-color-surface: teal; }\n",
  };
  const { after } = await save(t, files, { tokens: { "--educates-color-surface": { light: null } } });
  assert.equal(
    after[dashboard],
    '@import url("tokens.css");\n:root {\n  --educates-color-modes: dark;\n  --educates-color-surface: #f8f9fa;\n}\n\n[data-bs-theme="dark"] {\n  --educates-color-surface: #1c1c1c;\n}\n',
  );
});

test("so it does in a stylesheet whose page has no value of its own for the token", async (t) => {
  const imported = '@import url("tokens.css");\n';
  const files = {
    [dashboard]: `${imported}${sheet(["--educates-color-modes: dark"])}`,
    "tokens.css": ":root { --educates-code-background: teal; }\n",
  };
  const { after } = await save(t, files, { tokens: { "--educates-code-background": { light: null } } });
  const mix = (tint: string) => `--educates-code-background: color-mix(in srgb, var(--educates-color-background), ${tint})`;
  assert.equal(after[dashboard], `${imported}${sheet(["--educates-color-modes: dark", mix("yellow 12%")], [mix("#d29922 14%")])}`);
});

test("the triplet of an accent which refers to another token has the colour of each mode", async (t) => {
  const accent = "--educates-color-accent: var(--educates-color-ink)";
  const changes = { tokens: { "--educates-color-accent": { light: "var(--educates-color-ink)" } } };
  const ink = ["--educates-color-ink: #010203"];
  const dark = await save(t, everywhere(sheet(["--educates-color-modes: dark", ...ink], ["--educates-color-ink: #a0b0c0"])), changes);
  assert.equal(
    dark.after[portal],
    sheet(["--educates-color-modes: dark", ...ink, accent, "--bs-primary-rgb: 1, 2, 3"], ["--educates-color-ink: #a0b0c0", "--bs-primary-rgb: 160, 176, 192"]),
  );
  // A mode which the Theme doesn't offer is given nothing.
  const light = await save(t, everywhere(sheet(["--educates-color-modes: light", ...ink])), changes);
  assert.equal(light.after[portal], sheet(["--educates-color-modes: light", ...ink, accent, "--bs-primary-rgb: 1, 2, 3"]));
});

test("a Theme which goes to both modes keeps what a rule that is left alone gives dark mode", async (t) => {
  const theme = (modes: string) =>
    `html:root {\n  --educates-color-surface: navy;\n}\n\n:root {\n  --educates-color-modes: ${modes};\n  --educates-color-surface: #eee;\n}\n`;
  const { after } = await save(t, everywhere(theme("light")), { modes: ["light", "dark"] });
  // The rule for dark mode has to have a value, and would win over html:root.
  const dark = '[data-bs-theme="dark"] {\n  --educates-color-surface: navy;\n}\n';
  assert.equal(after[portal], `${theme("light dark")}\n${dark}`);
});

test("an accent which has to be written out as Educates' own stays where it is", async (t) => {
  const own = "--educates-color-accent: rgb(var(--bs-primary-rgb))";
  const files = {
    [dashboard]: `@import url("tokens.css");\n${sheet([both, own, "--mine: 1px"], [own, "--mine: 2px"])}`,
    "tokens.css": ":root { --educates-color-accent: teal; }\n",
  };
  const { after } = await save(t, files, { tokens: { "--educates-color-accent": { light: null, dark: null } } });
  assert.deepEqual(after, files);
});

test("a token which only a light value is put back for keeps its dark one", async (t) => {
  const files = everywhere(sheet([both, "--educates-color-background: #fdf6e3"], ["--educates-color-background: #002b36"]));
  const { after } = await save(t, files, { tokens: { "--educates-color-background": { light: null } } });
  assert.equal(after[dashboard], sheet([both], ["--educates-color-background: #002b36"]));
});

test("a size put back in dark mode alone, for which Educates has none, is unset there", async (t) => {
  const files = { [dashboard]: sheet(["--educates-terminal-font-size: 14px"], ["--educates-terminal-font-size: 16px"]) };
  const { after } = await save(t, files, { tokens: { "--educates-terminal-font-size": { dark: null } } });
  assert.match(after[dashboard], /\[data-bs-theme="dark"\] \{\n {2}--educates-terminal-font-size: initial;\n\}/);
});

test("the switch of the modes is saved in all three stylesheets", async (t) => {
  const { after } = await save(
    t,
    { [dashboard]: sheet(['--educates-color-modes: "dark light"', "--mine: 1px"]), [instructions]: "/* Nothing yet. */\n" },
    { modes: ["dark"] },
  );
  assert.deepEqual(after, {
    [dashboard]: sheet(["--educates-color-modes: dark", "--mine: 1px"]),
    [instructions]: `/* Nothing yet. */\n\n${sheet(["--educates-color-modes: dark"])}`,
    [portal]: sheet(["--educates-color-modes: dark"]),
  });
});

test("a stylesheet which declares the modes already is left as it wrote them", async (t) => {
  const { diff } = await save(
    t,
    { ...everywhere(sheet(['--educates-color-modes: "dark light"'])), [portal]: "" },
    { modes: ["light", "dark"] },
  );
  assert.deepEqual(diff.files.map(({ file }) => file), [portal]);
});

test("a Theme which goes from light to both modes has its colours kept to light mode", async (t) => {
  const files = everywhere(
    // The portal reads no code background, and the check asks for its dark value
    // all the same.
    sheet(["--educates-color-background: #fdf6e3", "--educates-code-background: #fffbe6", "--educates-radius-card: 0", "--bs-primary-rgb: 1, 2, 3"]),
  );
  const { after } = await save(t, files, { modes: ["light", "dark"] });
  assert.equal(
    after[portal],
    sheet(
      ["--educates-color-background: #fdf6e3", "--educates-code-background: #fffbe6", "--educates-radius-card: 0", "--bs-primary-rgb: 1, 2, 3", both],
      ["--educates-color-background: #0d1117", "--bs-primary-rgb: 13,110,253", "--educates-code-background: color-mix(in srgb, var(--educates-color-background), #d29922 14%)"],
    ),
  );
});

test("files which disagree on a token are left so by a save which doesn't touch it", async (t) => {
  const files: Files = {
    ...everywhere(sheet([both, "--educates-color-background: #fdf6e3"], ["--educates-color-background: #002b36"])),
    [portal]: sheet([both, "--educates-color-background: #eee"]),
  };
  const { after } = await save(t, files, { tokens: { "--educates-color-surface": { light: "#fff", dark: "#000" } } });
  for (const file of Object.keys(files)) {
    const lines = (text: string) => text.split("\n").filter((line) => line.includes("background"));
    assert.deepEqual(lines(after[file]), lines(files[file]));
  }
});

test("files which disagree on a token are brought together by a save of it", async (t) => {
  const files = {
    [dashboard]: sheet([both, "--educates-color-background: #fdf6e3"], ["--educates-color-background: #002b36"]),
    [instructions]: sheet([both]),
    [portal]: sheet([both, "--educates-color-background: #eee"], ["--educates-color-background: #111"]),
  };
  const change = { "--educates-color-background": { light: "#ffe", dark: "#123" } };
  const { after, tuner } = await save(t, files, { tokens: change });
  assert.deepEqual(after, everywhere(sheet([both, "--educates-color-background: #ffe"], ["--educates-color-background: #123"])));
  const { tokens } = JSON.parse((await tuner.ask("/api/tokens")).text);
  assert.deepEqual(tokens.find(({ name }: { name: string }) => name === "--educates-color-background").disagreement, {});
});

test("a file which has no dark value is given that of the Theme's others beside a new light one", async (t) => {
  const files = {
    ...everywhere(sheet([both, "--educates-color-accent: teal"], ["--educates-color-accent: navy"])),
    [portal]: sheet([both, "--educates-color-accent: teal"]),
  };
  const { after, tuner } = await save(t, files, { tokens: { "--educates-color-accent": { light: "#a0522d" } } });
  assert.match(after[portal], /\[data-bs-theme="dark"\] \{\n {2}--educates-color-accent: navy;\n {2}--bs-primary-rgb: 0, 0, 128;\n\}/);
  const { tokens } = JSON.parse((await tuner.ask("/api/tokens")).text);
  assert.deepEqual(tokens.find(({ name }: { name: string }) => name === "--educates-color-accent").disagreement, {});
});

test("tokens which the stylesheets import are given their new values after the import, and it is left alone", async (t) => {
  const tokens = sheet([both, "--educates-color-background: #fdf6e3"], ["--educates-color-background: #002b36"]);
  const imports = '@import url("tokens.css");\n';
  const files = { ...everywhere(imports), "tokens.css": tokens };
  const { after } = await save(t, files, { tokens: { "--educates-color-background": { light: "#eee8d5" } } });
  // The new light value comes after the imported dark one, which is so given again.
  const own = `${imports}\n${sheet(["--educates-color-background: #eee8d5"], ["--educates-color-background: #002b36"])}`;
  assert.deepEqual(after, { ...everywhere(own), "tokens.css": tokens });
});

test("a token which is imported is put back by giving Educates' own values", async (t) => {
  const tokens = sheet([both, "--educates-color-background: #fdf6e3"], ["--educates-color-background: #002b36"]);
  const imports = '@import url("tokens.css");\n';
  const { after } = await save(t, { ...everywhere(imports), "tokens.css": tokens }, {
    tokens: { "--educates-color-background": { light: null, dark: null } },
  });
  assert.equal(
    after[portal],
    `${imports}\n${sheet(["--educates-color-background: #fff"], ["--educates-color-background: #0d1117"])}`,
  );
});

test("stylesheets which import another of the three are edited once", async (t) => {
  const files = {
    [dashboard]: sheet([both, "--educates-color-background: #fdf6e3"], ["--educates-color-background: #002b36"]),
    [instructions]: `@import "${dashboard}";\n`,
    [portal]: `@import "${dashboard}";\n`,
  };
  const { after, diff } = await save(t, files, { tokens: { "--educates-color-background": { light: "#eee" } } });
  assert.deepEqual(diff.files.map(({ file }) => file), [dashboard]);
  assert.equal(after[dashboard], files[dashboard].replace("#fdf6e3", "#eee"));
  const removed = await save(t, files, { tokens: { "--educates-color-background": { light: null, dark: null } } });
  assert.deepEqual(removed.diff.files.map(({ file }) => file), [dashboard]);
});

test("a dark accent given through its triplet alone stays, beside a new light one", async (t) => {
  const files = everywhere(sheet([both, "--bs-primary-rgb: 1, 2, 3"], ["--bs-primary-rgb: 4, 5, 6"]));
  const { after } = await save(t, files, { tokens: { "--educates-color-accent": { light: "#a0522d" } } });
  assert.equal(
    after[portal],
    sheet(
      [both, "--bs-primary-rgb: 160, 82, 45", "--educates-color-accent: #a0522d"],
      ["--bs-primary-rgb: 4, 5, 6", "--educates-color-accent: rgb(var(--bs-primary-rgb))"],
    ),
  );
});

test("a change which the check would fail is refused, with what it says", async (t) => {
  const directory = await temporaryDirectory(t, everywhere(sheet([both])));
  const tuner = await openTuner(t, directory);
  for (const [name, value, reason] of [
    ["--educates-terminal-red", "color-mix(in srgb, red, blue)", /isn't a colour written as the terminals need it/],
    ["--educates-terminal-font-size", "1rem", /isn't a size in pixels/],
    ["--educates-color-surface", "var(--educates-color-suface)", /--educates-color-suface isn't one of Educates' theme tokens/],
  ] as const) {
    const answer = await askForDiff(tuner, { tokens: { [name]: { light: value } } });
    assert.equal(answer.status, 409, answer.text);
    assert.match(answer.text, reason);
  }
});

test("a mistake which the Theme has already doesn't keep a save from it", async (t) => {
  const files = everywhere(sheet([both, "--educates-color-acent: red"]));
  const { after, diff } = await save(t, files, { tokens: { "--educates-radius-card": { light: "0" } } });
  assert.match(after[portal], /--educates-radius-card: 0;/);
  assert.deepEqual(diff.notes, []);
});

test("a mistake which a save adds to a Theme that doesn't pass the check is said with the diff", async (t) => {
  // The files declare other modes, so the check looks for a dark value in each.
  const files = { ...everywhere(""), [dashboard]: sheet([both]) };
  const { after, diff } = await save(t, files, { tokens: { "--educates-color-background": { light: "#eee" } } });
  assert.equal(after[dashboard], sheet([both, "--educates-color-background: #eee"], ["--educates-color-background: #0d1117"]));
  assert.equal(after[portal], sheet(["--educates-color-background: #eee"]));
  assert.equal(diff.notes.length, 2);
  assert.match(diff.notes.join("\n"), /training-portal\.css: --educates-color-background has no dark value/);
});

test("Educates' default Theme, and a draft, are saved with nothing but the change", async (t) => {
  const defaultTheme = "installer/charts/educates-training-platform/charts/session-manager/files/default-website-theme";
  const files: Files = {};
  for (const name of [dashboard, instructions, portal]) {
    files[name] = await readFile(join(checkout, defaultTheme, name), "utf8");
  }
  const tokens = { "--educates-terminal-red": { light: "#dc322f" } };
  const { after } = await save(t, files, { tokens });
  assert.deepEqual(after, { ...files, [dashboard]: files[dashboard].replace("red: #cf222e", "red: #dc322f") });

  const directory = join(await temporaryDirectory(t, {}), "draft");
  assert.equal((await themeTuner("draft", "--brand-color", "#0f766e", directory)).code, 0);
  const draft = await saveTo(await openTuner(t, directory), directory, { tokens });
  assert.deepEqual(draft.diff.files.map(({ file }) => file), [dashboard]);
  assert.equal(draft.after[dashboard], draft.before[dashboard].replace("red: #cf222e", "red: #dc322f"));
});
