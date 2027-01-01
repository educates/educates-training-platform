import assert from "node:assert/strict";
import { rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { copiedCheckout, dashboard, openDefaults, operatorTest, saveDefaults, themesPage, valueIn } from "./defaults.ts";
import { confirm, diffOf, type Changes } from "./saving.ts";

const line = "--educates-color-line";
const accent = "--educates-color-accent";

// A themes page with the sections and the forms of entry which the real one
// has.
const page = `(workshop-theme-tokens)=
* \`\`${line}\`\` - An example, \`\`#dee2e6\`\`.

(workshop-theme-role-tokens)=
* \`\`${line}\`\` - Borders, \`\`#DEE2E6\`\`, which sets \`\`--bs-border-color\`\`.
* \`\`${accent}\`\` - The colour of \`\`--bs-primary-rgb\`\`, \`\`#0d6efd\`\`.
* \`\`--educates-color-accent-soft\`\` - The accent mixed with 80 percent of the background, \`\`#cfe2ff\`\`.
* \`\`--educates-color-header\`\` - The bar. Its value is the accent.

(workshop-theme-component-tokens)=
* \`\`--educates-code-ink\`\` - The text of inline code. Defaults to \`\`--educates-color-ink\`\`.
* \`\`--educates-action-header-background\`\` - A header, \`\`rgb(158, 197, 254)\`\`.

(terminal-colours-and-font-size)=
| --educates-terminal-red                  | red                 | #cc0000                  |

(workshop-theme-color-modes)=
* \`\`${line}\`\` - \`\`#30363d\`\`.
* \`\`${accent}\`\` - The colour of \`\`--bs-primary-rgb\`\`, as in light mode.
* \`\`--educates-admonition-warning-ink\`\`, \`\`--educates-admonition-warning-background\`\` and \`\`--educates-admonition-warning-line\`\` - \`\`#e3b341\`\`, \`\`#2a2111\`\` and \`\`#5c4813\`\`.
| --educates-terminal-red                  | #e66b62                 |

(educates-default-theme)=
| --educates-terminal-red                  | #cf222e                 |
`;

const followUps = async (t: TestContext, changes: Changes) =>
  (await saveDefaults(t, changes, { [themesPage]: page })).followUps.map((text) => text.replace(themesPage, "PAGE"));

test("a line of the themes page of the user docs which gives the old value is named, with the new one", async (t) => {
  const { followUps, before } = await saveDefaults(t, { tokens: { [line]: { light: "#d0d0d8", dark: "#404650" } } });
  const [light, dark, ...others] = followUps;
  assert.deepEqual(others, []);
  for (const [text, mode, now] of [[light, "light", "#d0d0d8"], [dark, "dark", "#404650"]] as const) {
    assert.ok(text.startsWith(`${themesPage}:`), text);
    const given = valueIn(before[dashboard], line, mode);
    assert.ok(text.endsWith(` gives ${given} for ${line} in ${mode} mode, which is ${now} now.`), text);
  }
});

test("the line is that of the mode and the section, whatever way the colour is written in", async (t) => {
  assert.deepEqual(await followUps(t, { tokens: { [line]: { light: "rgb(208 208 216)" } } }), [
    `PAGE:5 gives #DEE2E6 for ${line} in light mode, which is #d0d0d8 now.`,
  ]);
  assert.deepEqual(await followUps(t, { tokens: { [line]: { dark: "#404650" } } }), [
    `PAGE:18 gives #30363d for ${line} in dark mode, which is #404650 now.`,
  ]);
});

test("a colour which follows from the one changed is named too, and words are to be read again", async (t) => {
  assert.deepEqual(await followUps(t, { tokens: { [accent]: { light: "#a0522d" } } }), [
    `PAGE:6 gives #0d6efd for ${accent} in light mode, which is #a0522d now.`,
    "PAGE:7 gives #cfe2ff for --educates-color-accent-soft in light mode, which is #ecdcd5 now.",
    "PAGE:12 gives rgb(158, 197, 254) for --educates-action-header-background in light mode, which is #d9baab now.",
    `PAGE:19 describes ${accent}. See that it still holds.`,
  ]);
  assert.deepEqual(await followUps(t, { tokens: { "--educates-code-ink": { light: "#222222" } } }), [
    "PAGE:11 describes --educates-code-ink. See that it still holds.",
  ]);
});

test("each of several tokens in one line has the value in its place", async (t) => {
  const changes = { tokens: { "--educates-admonition-warning-background": { dark: "#332200" } } };
  assert.deepEqual(await followUps(t, changes), [
    "PAGE:20 gives #2a2111 for --educates-admonition-warning-background in dark mode, which is #332200 now.",
  ]);
});

test("a terminal colour is named in the table of its mode, with the operator's test of the default Theme", async (t) => {
  assert.deepEqual(await followUps(t, { tokens: { "--educates-terminal-red": { light: "#b01020", dark: "#ff8080" } } }), [
    "PAGE:21 gives #e66b62 for --educates-terminal-red in dark mode, which is #ff8080 now.",
    "PAGE:24 gives #cf222e for --educates-terminal-red in light mode, which is #b01020 now.",
    `${operatorTest} checks the terminal colours of the default Theme, such as their contrast. Run it with make ci-operator.`,
  ]);
});

test("the page is named as a whole for what it has no entry for", async (t) => {
  for (const name of [".btn-primary { --bs-btn-hover-bg }", "--educates-code-background"]) {
    assert.deepEqual(await followUps(t, { tokens: { [name]: { light: "#102030" } } }), [
      `PAGE has no entry for ${name}, but can describe it. See that it still holds.`,
    ]);
  }
});

test("each save names what is left of those before it too, until the page is right", async (t) => {
  const copy = await copiedCheckout(t, { [themesPage]: page });
  const tuner = await openDefaults(t, copy);
  const saved = async (changes: Changes): Promise<string[]> =>
    JSON.parse((await confirm(tuner, await diffOf(tuner, changes))).text).followUps;
  await saved({ tokens: { [line]: { light: "#d0d0d8" } } });
  const [first, second] = await saved({ tokens: { [line]: { light: "#a0a0a8" }, [accent]: { dark: "#6090ff" } } });
  assert.match(first, /:5 gives #DEE2E6 for .* which is #a0a0a8 now\.$/);
  assert.match(second, /:19 describes/);
  await writeFile(join(copy, themesPage), page.replace("#DEE2E6", "#a0a0a8"));
  const left = await saved({ tokens: { [accent]: { dark: "#0d6efd" } } });
  assert.deepEqual(left, []);
});

test("a line which already gives the new value isn't named", async (t) => {
  const ahead = page.replace("#DEE2E6", "#d0d0d8");
  const { followUps } = await saveDefaults(t, { tokens: { [line]: { light: "#d0d0d8" } } }, { [themesPage]: ahead });
  assert.deepEqual(followUps, []);
});

test("a checkout without the page can be saved too", async (t) => {
  const copy = await copiedCheckout(t);
  await rm(join(copy, themesPage));
  const tuner = await openDefaults(t, copy);
  const answer = await confirm(tuner, await diffOf(tuner, { tokens: { [line]: { light: "#d0d0d8" } } }));
  assert.equal(answer.status, 200, answer.text);
  assert.match(JSON.parse(answer.text).followUps.join(), /workshop-themes\.md has no entry/);
});
