// Saves terminal values which refer to other properties. The check judges them by
// what they resolve to, and so does a save.

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { checkout, themeTuner } from "./command-line.ts";
import { copiedCheckout, openDefaults, saveDefaults, themeDashboard, valueIn, withValue } from "./defaults.ts";
import { stylesheets } from "./generated-theme.ts";
import { askForDiff, filesIn, save } from "./saving.ts";

const red = "--educates-terminal-red";
const ink = "--educates-color-ink";

test("a terminal colour which refers to a plain one is saved, and the Theme passes the check", async (t) => {
  const { after, tuner, directory } = await save(t, {}, {
    modes: ["light", "dark"],
    tokens: { [red]: { light: `var(${ink})`, dark: "rgb(var(--bs-primary-rgb))" } },
  });
  assert.equal(valueIn(after["workshop-dashboard.css"], red, "light"), `var(${ink})`);
  assert.equal(valueIn(after["workshop-dashboard.css"], red, "dark"), "rgb(var(--bs-primary-rgb))");
  assert.equal((await themeTuner("check", directory)).code, 0);

  // One it refers to can't become a mix.
  const answer = await askForDiff(tuner, { tokens: { [ink]: { dark: "#eee", light: "color-mix(in srgb, #000, #333)" } } });
  assert.equal(answer.status, 409, answer.text);
  assert.match(answer.text, /no longer pass the check:.*workshop-dashboard\.css: --educates-terminal-red is var/s);
  assert.match(answer.text, /in light mode resolves to color-mix\(in srgb, #000, #333\)/);
  assert.deepEqual(await filesIn(directory), after);
});

test("a terminal colour is saved with the fallback of a reference to a property which refers to itself", async (t) => {
  const before = ":root {\n  --educates-color-modes: light dark;\n  --loop: var(--loop);\n}\n";
  const files = Object.fromEntries(stylesheets.map((name) => [name, before]));
  const { after, tuner, directory } = await save(t, files, { tokens: { [red]: { light: "var(--loop, #a00)", dark: "#f99" } } });
  assert.equal(valueIn(after["workshop-dashboard.css"], red, "light"), "var(--loop, #a00)");
  assert.equal((await themeTuner("check", directory)).code, 0);

  const answer = await askForDiff(tuner, { tokens: { [red]: { light: "var(--loop, color-mix(in srgb, red, blue))" } } });
  assert.equal(answer.status, 409, answer.text);
  assert.match(answer.text, /in light mode resolves to color-mix\(in srgb, red, blue\)/);
});

test("a terminal colour which refers to a mix, or to nothing, is refused as the check would fail it", async (t) => {
  const { tuner } = await save(t, {}, { modes: ["light", "dark"] });
  for (const [value, reason] of [
    ["var(--educates-color-accent-soft)", /in light mode resolves to color-mix\(in srgb, rgb\(13, ?110, ?253\) 20%, #fff\w*\)/],
    ["var(--brand)", /in light mode resolves to nothing, since --brand isn't set/],
  ] as const) {
    const answer = await askForDiff(tuner, { tokens: { [red]: { light: value, dark: "#f99" } } });
    assert.equal(answer.status, 409, value);
    assert.match(answer.text, reason);
  }
});

test("a terminal colour of Educates' own can refer to a plain one, as those stylesheets have it", async (t) => {
  const { copy, after } = await saveDefaults(t, { tokens: { [red]: { light: `var(${ink})` } } });
  assert.equal(valueIn(after[themeDashboard], red, "light"), `var(${ink})`);
  const check = await themeTuner("check", "--checkout", copy, join(copy, dirname(themeDashboard)));
  assert.equal(check.code, 0, check.stdout);
});

test("a change to Educates' own which makes a terminal colour refer to a mix is refused", async (t) => {
  const css = await readFile(join(checkout, themeDashboard), "utf8");
  const copy = await copiedCheckout(t, { [themeDashboard]: withValue(css, red, "light", `var(${ink})`) });
  const tuner = await openDefaults(t, copy);
  const answer = await askForDiff(tuner, { tokens: { [ink]: { light: "color-mix(in srgb, #000, #333)" } } });
  assert.equal(answer.status, 409, answer.text);
  assert.match(answer.text, /workshop-dashboard\.css: --educates-terminal-red is var\(--educates-color-ink\), which in light mode/);
});
