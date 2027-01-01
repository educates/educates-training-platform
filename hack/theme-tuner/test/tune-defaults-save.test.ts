import assert from "node:assert/strict";
import { rename, rm, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { test, type TestContext } from "node:test";
import { temporaryDirectory } from "./command-line.ts";
import {
  copiedCheckout,
  dashboard,
  instructions,
  openDefaults,
  portal,
  roleStylesheets,
  saveDefaults,
  stylesheetsIn,
  themeDashboard,
  valueIn,
  withLineAfter,
  withValue,
} from "./defaults.ts";
import { askForDiff, confirm, diffOf, type Changes, type Files } from "./saving.ts";

const line = "--educates-color-line";

// The stylesheets which a save changed, and no others.
const changedIn = (before: Files, after: Files) => Object.keys(after).filter((file) => after[file] !== before[file]);

test("a value is changed where it stands, in every stylesheet which declares it for that mode", async (t) => {
  const { before, after } = await saveDefaults(t, { tokens: { [line]: { light: "#d0d0d8", dark: "#404650" } } });
  assert.deepEqual(changedIn(before, after), roleStylesheets);
  for (const file of roleStylesheets) {
    assert.equal(after[file], withValue(withValue(before[file], line, "light", "#d0d0d8"), line, "dark", "#404650"));
  }
});

test("a dark terminal colour is changed in the dashboard's stylesheet and in the default Theme's", async (t) => {
  const red = "--educates-terminal-red";
  const { before, after } = await saveDefaults(t, { tokens: { [red]: { dark: "#ff8080" } } });
  assert.deepEqual(changedIn(before, after), [dashboard, themeDashboard]);
  for (const file of [dashboard, themeDashboard]) assert.equal(after[file], withValue(before[file], red, "dark", "#ff8080"));
});

test("a light terminal colour is changed in the default Theme's stylesheet alone, which has the only one", async (t) => {
  const red = "--educates-terminal-red";
  const { before, after } = await saveDefaults(t, { tokens: { [red]: { light: "#b01020" } } });
  assert.deepEqual(changedIn(before, after), [themeDashboard]);
  assert.equal(after[themeDashboard], withValue(before[themeDashboard], red, "light", "#b01020"));
});

const accent = "--educates-color-accent";
const strongAccent = "--educates-color-accent-strong";

test("an accent is saved as its Bootstrap triplet alone, beside the token which takes its value from it", async (t) => {
  const { before, after } = await saveDefaults(t, {
    tokens: { [accent]: { light: "#a0522d", dark: "rgb(210 135 95)" }, [strongAccent]: { light: "sienna", dark: "#e0a585" } },
  });
  assert.deepEqual(changedIn(before, after), roleStylesheets);
  for (const file of roleStylesheets) {
    const wanted = [
      [accent, "light", "--bs-primary-rgb: 160, 82, 45;"],
      [strongAccent, "light", "--bs-link-color-rgb: 160, 82, 45;"],
      [accent, "dark", "--bs-primary-rgb: 210, 135, 95;"],
      [strongAccent, "dark", "--bs-link-color-rgb: 224, 165, 133;"],
    ] as const;
    assert.equal(after[file], wanted.reduce((css, [name, mode, added]) => withLineAfter(css, name, mode, added), before[file]));
  }
});

test("a light accent alone has the dark one written beside it, which it would replace", async (t) => {
  const { before, after } = await saveDefaults(t, { tokens: { [strongAccent]: { light: "#8b4513" } } });
  for (const file of roleStylesheets) {
    const light = withLineAfter(before[file], strongAccent, "light", "--bs-link-color-rgb: 139, 69, 19;");
    // Bootstrap's own dark value.
    assert.equal(after[file], withLineAfter(light, strongAccent, "dark", "--bs-link-color-rgb: 110, 168, 254;"));
  }
});

test("a dark accent alone is written for dark mode alone, and then changed where it stands", async (t) => {
  const { tuner, copy, before, after } = await saveDefaults(t, { tokens: { [accent]: { dark: "#6090ff" } } });
  for (const file of roleStylesheets) {
    assert.equal(after[file], withLineAfter(before[file], accent, "dark", "--bs-primary-rgb: 96, 144, 255;"));
  }
  await confirm(tuner, await diffOf(tuner, { tokens: { [accent]: { dark: "#0000ff" } } }));
  const again = await stylesheetsIn(copy);
  for (const file of roleStylesheets) assert.equal(again[file], after[file].replace("96, 144, 255", "0, 0, 255"));
});

for (const [written, light, dark] of [
  ["as the tuner writes it", "160, 82, 45", "210, 135, 95"],
  ["without spaces", "160,82,45", "210,135,95"],
]) {
  test(`a triplet which is there, ${written}, keeps its bytes until its value changes`, async (t) => {
    const css = await stylesheetsIn(await copiedCheckout(t));
    for (const [name, triplet] of [[accent, "--bs-primary-rgb"], [strongAccent, "--bs-link-color-rgb"]]) {
      const files = Object.fromEntries(
        roleStylesheets.map((file) => {
          const withLight = withLineAfter(css[file], name, "light", `${triplet}: ${light};`);
          return [file, withLineAfter(withLight, name, "dark", `${triplet}: ${dark};`)];
        }),
      );
      for (const [change, mode, value] of [
        // The other mode's value isn't changed.
        [{ light: "#8b4513" }, "light", "139, 69, 19"],
        [{ dark: "#e0a585" }, "dark", "224, 165, 133"],
        // One of the two is what the stylesheets have already.
        [{ light: "#8b4513", dark: "#d2875f" }, "light", "139, 69, 19"],
        [{ light: "#a0522d", dark: "#e0a585" }, "dark", "224, 165, 133"],
      ] as const) {
        const { before, after } = await saveDefaults(t, { tokens: { [name]: change } }, files);
        assert.deepEqual(changedIn(before, after), roleStylesheets);
        for (const file of roleStylesheets) assert.equal(after[file], withValue(before[file], triplet, mode, value));
      }
    }
  });
}

test("a value which differs in the spaces of a text in it is saved", async (t) => {
  const font = "--educates-font-heading";
  const names = ['"Example Sans", serif', '"ExampleSans", serif'];
  const css = await stylesheetsIn(await copiedCheckout(t));
  const files = Object.fromEntries(roleStylesheets.map((file) => [file, withValue(css[file], font, "light", names[0])]));
  const { before, after } = await saveDefaults(t, { tokens: { [font]: { light: names[1] } } }, files);
  for (const file of roleStylesheets) assert.equal(after[file], withValue(before[file], font, "light", names[1]));
});

test("an accent can follow another token which changes with it", async (t) => {
  const changes = { tokens: { [accent]: { light: "var(--educates-color-ink)" }, "--educates-color-ink": { light: "#102030" } } };
  const { after } = await saveDefaults(t, changes);
  for (const file of roleStylesheets) assert.equal(valueIn(after[file], "--bs-primary-rgb", "light"), "16, 32, 48");
});

test("an accent can follow the other's triplet, which changes with it", async (t) => {
  const changes = { tokens: { [accent]: { light: "#a0522d", dark: "#d2875f" }, [strongAccent]: { light: "rgb(var(--bs-primary-rgb))" } } };
  const { after } = await saveDefaults(t, changes);
  for (const file of roleStylesheets) {
    assert.equal(valueIn(after[file], "--bs-link-color-rgb", "light"), "160, 82, 45");
    assert.equal(valueIn(after[file], "--bs-link-color-rgb", "dark"), "110, 168, 254");
  }
});

const hover = ".btn-primary { --bs-btn-hover-bg }";
const hoverBorder = ".btn-primary { --bs-btn-hover-border-color }";

test("a mix in the rule of an element is changed there, and its dark value gets a rule for dark mode after it", async (t) => {
  const { before, after } = await saveDefaults(t, {
    tokens: { [hover]: { light: "color-mix(in srgb, var(--educates-color-accent) 70%, black)", dark: "#102030" } },
  });
  assert.deepEqual(changedIn(before, after), roleStylesheets);
  for (const [file, indent] of [[dashboard, "\t"], [instructions, "    "], [portal, "  "]]) {
    const [rule] = /\.btn-primary \{[^}]*\}\n/.exec(before[file])!;
    const changed = rule.replace(/(--bs-btn-hover-bg: .*) 85%/, "$1 70%");
    const added = `\n[data-bs-theme="dark"] .btn-primary {\n${indent}--bs-btn-hover-bg: #102030;\n}\n`;
    assert.notEqual(changed, rule);
    assert.equal(after[file], before[file].replace(rule, () => changed + added));
  }
});

test("a second mix of the same element goes in the rule for dark mode which is there", async (t) => {
  const { after } = await saveDefaults(t, { tokens: { [hoverBorder]: { dark: "#203040" }, [hover]: { dark: "#102030" } } });
  for (const file of roleStylesheets) {
    const rules = after[file].match(/\[data-bs-theme="dark"\] \.btn-primary \{[^}]*\}/g);
    assert.equal(rules?.length, 1);
    assert.match(rules[0], /\{\n\s+--bs-btn-hover-bg: #102030;\n\s+--bs-btn-hover-border-color: #203040;\n\}/);
  }
});

test("a mix for the page as a whole is changed as a token is", async (t) => {
  const name = "--bs-link-hover-color";
  const value = "color-mix(in srgb, var(--educates-color-accent-strong) 60%, white)";
  const { before, after } = await saveDefaults(t, { tokens: { [name]: { dark: value } } });
  for (const file of roleStylesheets) assert.equal(after[file], withValue(before[file], name, "dark", value));
});

test("a token with a light value alone gets its dark one in the rule for dark mode, after the token it follows", async (t) => {
  const { before, after } = await saveDefaults(t, {
    tokens: { "--educates-action-header-ink": { dark: "#eeeeee" }, "--educates-code-ink": { light: "#222222" } },
  });
  assert.deepEqual(changedIn(before, after), [instructions]);
  const light = withValue(before[instructions], "--educates-code-ink", "light", "#222222");
  const line = "--educates-action-header-ink: #eeeeee;";
  assert.equal(after[instructions], withLineAfter(light, "--educates-code-block-background", "dark", line));
});

// Asks for the diff of changes which can't be saved, and gives the reason. It
// checks that nothing was written.
async function refused(t: TestContext, changes: Changes, files: Files = {}): Promise<{ status: number; text: string }> {
  const copy = await copiedCheckout(t, files);
  const tuner = await openDefaults(t, copy);
  const before = await stylesheetsIn(copy);
  const { status, text } = await askForDiff(tuner, changes);
  assert.deepEqual(await stylesheetsIn(copy), before);
  return { status, text };
}

for (const [name, changes, status, reason] of [
  ["an accent which isn't opaque", { tokens: { [accent]: { light: "rgba(1, 2, 3, 0.5)" } } }, 409, /--bs-primary-rgb.*opaque/],
  ["an accent the tuner can't read", { tokens: { [accent]: { dark: "lab(40% 56 39)" } } }, 409, /lab\(40% 56 39\) in dark mode/],
  ["an accent which refers to itself", { tokens: { [accent]: { light: "var(--educates-color-header)" } } }, 409, /--educates-color-accent can't be/],
  ["a name which isn't a token", { tokens: { "--educates-color-nothing": { light: "red" } } }, 409, /isn't one of Educates' theme tokens/],
  ["a reference to an unknown token", { tokens: { [line]: { light: "var(--educates-nope)" } } }, 409, /--educates-nope isn't one of/],
  ["a colour the terminals can't read", { tokens: { "--educates-terminal-red": { light: "var(--educates-color-accent-soft)" } } }, 409, /workshop-dashboard\.css: --educates-terminal-red is var/],
  ["a value which can't be a colour", { tokens: { [line]: { light: "#d0d0d8#404650" } } }, 400, /--educates-color-line, since it is more than one value/],
  ["an accent which can't be a colour", { tokens: { [accent]: { dark: "blurple" } } }, 400, /--educates-color-accent, since it isn't a colour/],
  ["a mix which can't be a colour", { tokens: { "--bs-link-hover-color": { dark: "color-mix(in srgb, red, 4px)" } } }, 400, /--bs-link-hover-color, since it isn't a colour/],
  ["a token no stylesheet declares", { tokens: { "--educates-terminal-font-size": { light: "14px" } } }, 409, /No stylesheet of Educates gives/],
  ["the modes", { modes: ["light"] }, 400, /Only a Theme/],
  ["a value to put back", { tokens: { [line]: { light: null } } }, 400, /Only a Theme/],
] as [string, Changes, number, RegExp][]) {
  test(`${name}: refused, with the reason`, async (t) => {
    const answer = await refused(t, changes);
    assert.equal(answer.status, status, answer.text);
    assert.match(answer.text, reason);
  });
}

test("a value which another rule wins over is refused, with the place of that rule", async (t) => {
  const css = (await stylesheetsIn(await copiedCheckout(t)))[portal];
  const rule = `html:root {\n  ${line}: red;\n}\n`;
  const { status, text } = await refused(t, { tokens: { [line]: { light: "#d0d0d8" } } }, { [portal]: css + rule });
  assert.equal(status, 409);
  assert.ok(text.includes(`${portal}:${(css + rule).split("\n").length - 2} would still set it to red`), text);
});

test("a checkout which became a symbolic link since the diff isn't written through", async (t) => {
  const [copy, other] = [await copiedCheckout(t), await copiedCheckout(t)];
  // The path it is opened with can have a link in it.
  const link = join(await temporaryDirectory(t, {}), "checkout");
  await symlink(copy, link);
  const tuner = await openDefaults(t, link);
  const changes = { tokens: { [line]: { light: "#d0d0d8" } } };
  assert.equal((await confirm(tuner, await diffOf(tuner, changes))).status, 200);

  const before = await stylesheetsIn(other);
  const diff = await diffOf(tuner, { tokens: { [line]: { light: "#c0c0c8" } } });
  for (const [file, css] of Object.entries(await stylesheetsIn(copy))) await writeFile(join(other, file), css);
  const same = await stylesheetsIn(other);
  assert.notDeepEqual(same, before);
  await rename(copy, `${copy}-moved`);
  t.after(() => rm(`${copy}-moved`, { recursive: true, force: true }));
  await symlink(other, copy);
  const answer = await confirm(tuner, diff);
  assert.equal(answer.status, 409, answer.text);
  assert.match(answer.text, /directory.*Nothing was written/);
  assert.deepEqual(await stylesheetsIn(other), same);
});

test("a stylesheet reached through a symbolic link is refused, and the link stays", async (t) => {
  const copy = await copiedCheckout(t);
  const styles = join(copy, portal, "..");
  await rename(styles, `${styles}-elsewhere`);
  await symlink(`${styles}-elsewhere`, styles);
  const { status, text } = await askForDiff(await openDefaults(t, copy), { tokens: { [line]: { light: "#d0d0d8" } } });
  assert.equal(status, 409);
  assert.match(text, /project\.css is reached through a symbolic link/);
});

test("a stylesheet which is only read can be reached through one", async (t) => {
  const copy = await copiedCheckout(t);
  const libraries = join(copy, instructions, "../../libraries");
  await rename(libraries, `${libraries}-elsewhere`);
  await symlink(`${libraries}-elsewhere`, libraries);
  const tuner = await openDefaults(t, copy);
  const answer = await confirm(tuner, await diffOf(tuner, { tokens: { [line]: { light: "#d0d0d8" } } }));
  assert.equal(answer.status, 200, answer.text);
});
