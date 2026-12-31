import assert from "node:assert/strict";
import { test } from "node:test";
import { save } from "./saving.ts";

const dashboard = "workshop-dashboard.css";
const red = "--educates-terminal-red";
const root = `:root {\n  --educates-color-modes: light dark;\n  ${red}: teal;\n}\n\n[data-bs-theme="dark"] {\n  ${red}: navy;\n}\n`;
const change = { tokens: { [red]: { light: "#dc322f" } } };

for (const [name, rule, note] of [
  [
    "a rule for light mode, which wins over that for the page",
    `[data-bs-theme="light"] {\n  ${red}: olive;\n}\n`,
    `The value saved for ${red} won't show in light mode, since ${dashboard}:11 sets it to olive under [data-bs-theme="light"], which the tuner leaves alone.`,
  ],
  [
    "a rule which applies at some times",
    `@media print {\n  :root { ${red}: black; }\n}\n`,
    `The value saved for ${red} may not show everywhere, since ${dashboard}:11 sets it to black under @media print :root, which the tuner leaves alone.`,
  ],
  [
    "a rule for part of the page",
    `#terminal-2 {\n  ${red}: pink;\n}\n`,
    `The value saved for ${red} may not show everywhere, since ${dashboard}:11 sets it to pink under #terminal-2, which the tuner leaves alone.`,
  ],
] as const) {
  test(`${name} is named with the diff, and left as it is`, async (t) => {
    const { diff, after } = await save(t, { [dashboard]: `${root}\n${rule}` }, change);
    assert.deepEqual(diff.notes, [note]);
    assert.equal(after[dashboard], `${root.replace("teal", "#dc322f")}\n${rule}`);
  });
}

test("the line a note gives is that of the file as it is before the save", async (t) => {
  const before = `:root { --educates-color-modes: light dark; }\n[data-bs-theme="light"] { ${red}: olive; }\n`;
  const { diff } = await save(t, { [dashboard]: before }, change);
  assert.equal(diff.notes.length, 1);
  assert.match(diff.notes[0], /workshop-dashboard\.css:2 sets it to olive/);
});

test("an imported value which wins over that for the page is named", async (t) => {
  const { diff, after } = await save(
    t,
    {
      [dashboard]: '@import url("tokens.css");\n',
      "tokens.css": `html[data-bs-theme="dark"] {\n  ${red}: navy !important;\n}\n`,
    },
    { modes: ["light", "dark"], tokens: { [red]: { light: "#dc322f", dark: "#ff8080" } } },
  );
  assert.match(after[dashboard], new RegExp(`\\[data-bs-theme="dark"\\] \\{\n {2}${red}: #ff8080 !important;`));
  assert.deepEqual(diff.notes, [
    `The value saved for ${red} won't show in dark mode, since tokens.css:2 sets it to navy under html[data-bs-theme="dark"], which the tuner leaves alone.`,
  ]);
});

test("a rule which a save edits for the page is named when it is for something else too", async (t) => {
  const before = `:root,\n.preview,\n.card {\n  ${red}: teal;\n}\n`;
  const { diff } = await save(t, { [dashboard]: before }, change);
  assert.deepEqual(diff.notes, [
    `${dashboard}:4 sets ${red} for .preview and .card too, so what is saved is for them as well.`,
  ]);
});

test("its line is that of the file as it is before the save too, whether it is changed or taken out", async (t) => {
  const before = `:root {\n  --mine: 1px;\n}\n:root, .card {\n  ${red}: teal;\n}\n`;
  for (const light of ["#dc322f", null]) {
    const { diff } = await save(t, { [dashboard]: before }, { modes: ["light"], tokens: { [red]: { light } } });
    assert.deepEqual(diff.notes, [`${dashboard}:5 sets ${red} for .card too, so what is saved is for it as well.`]);
  }
});

test("nothing is said of a rule which doesn't win, or of a token which isn't saved", async (t) => {
  const others = `html { ${red}: olive; }\n#terminal-2 { --educates-terminal-blue: pink; }\n`;
  const { diff } = await save(t, { [dashboard]: `${root}\n${others}` }, change);
  assert.deepEqual(diff.notes, []);
});

test("a triplet which can't follow its token stays as it is, and is named", async (t) => {
  const before = ":root {\n  --educates-color-accent: teal;\n  --bs-primary-rgb: 0, 128, 128;\n}\n";
  const files = { [dashboard]: before, "workshop-instructions.css": before, "training-portal.css": before };
  const { diff, after } = await save(t, files, {
    tokens: { "--educates-color-accent": { light: "lab(40% 56.6 39)" } },
  });
  assert.equal(after[dashboard], before.replace("teal", "lab(40% 56.6 39)"));
  assert.deepEqual(diff.notes, [
    "Bootstrap's --bs-primary-rgb can't follow --educates-color-accent in light mode, since lab(40% 56.6 39) is written in a way the tuner can't read, and stays at 0, 128, 128.",
  ]);
});

test("a mode which the Theme doesn't offer has nothing said of it", async (t) => {
  const before = `:root {\n  --educates-color-modes: dark;\n  ${red}: teal;\n}\n[data-bs-theme="light"] { ${red}: olive; }\n`;
  const { diff } = await save(t, { [dashboard]: before }, { tokens: { [red]: { dark: "#ff8080" } } });
  assert.deepEqual(diff.notes, []);
});
