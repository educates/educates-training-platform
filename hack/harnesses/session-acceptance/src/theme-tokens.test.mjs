import assert from "node:assert/strict";
import { test } from "node:test";
import { VERSION_3, VERSION_4 } from "./platforms.mjs";
import { THEME_PROPERTY, themeFiles } from "./theme.mjs";
import { themeTokenChecksApply, themeTokenProblems } from "./theme-tokens.mjs";

test("the run's theme sets the accent role token in the dashboard's and the instructions' style sheets, and keeps the run's marker", () => {
  const files = themeFiles("run-1");
  for (const name of ["workshop-dashboard.css", "workshop-instructions.css"]) {
    assert.match(files[name], /--educates-color-accent:\s*#7b33ea;/, name);
  }
  assert.match(files["workshop-dashboard.css"], new RegExp(`${THEME_PROPERTY}: "run-1"`));
  assert.match(files["training-portal.css"], new RegExp(`${THEME_PROPERTY}: "run-1"`));
});

test("the run's theme sets the instructions' page background component token, and styles Educates' own classes in both style sheets", () => {
  const files = themeFiles("run-1");
  assert.match(files["workshop-instructions.css"], /--educates-page-background:\s*#f3edfb;/);
  assert.match(files["workshop-instructions.css"], /\.header\.page-navbar\.bg-primary\s*\{\s*background-color:\s*#331167\s*!important;/);
  assert.match(files["workshop-dashboard.css"], /div#terminate-session-dialog\s*\{\s*background-color:\s*#331167;/);
});

test("the theme tokens are checked on a version 4 install, and not on 3.x, whose style sheets read no token", () => {
  assert.equal(themeTokenChecksApply(VERSION_4), true);
  assert.equal(themeTokenChecksApply(VERSION_3), false);
});

const SEEN = {
  page: "instructions",
  what: "the component token --educates-page-background",
  element: "page",
  selector: ".page-content",
  property: "background-color",
  expected: "rgb(243, 237, 251)",
};

test("an element showing the colour its token or the theme's rule gives it is no problem", () => {
  assert.deepEqual(themeTokenProblems([{ ...SEEN, actual: "rgb(243, 237, 251)" }]), []);
});

test("an element showing another colour than its token or the theme's rule gives it is a problem naming the page, the element and both colours", () => {
  assert.deepEqual(themeTokenProblems([{ ...SEEN, actual: "rgb(250, 250, 250)" }]), [
    "theme tokens: the instructions' page (.page-content) does not follow the component token --educates-page-background: its background-color is rgb(250, 250, 250), not rgb(243, 237, 251)",
  ]);
});

test("an element the page lacks is a problem, unless the check allows the page to lack it", () => {
  assert.deepEqual(themeTokenProblems([{ ...SEEN, actual: null }]), [
    "theme tokens: the instructions show no page (.page-content) to check the component token --educates-page-background on",
  ]);
  assert.deepEqual(themeTokenProblems([{ ...SEEN, optional: true, actual: null }]), []);
});

test("a page the check could not read is a problem saying why", () => {
  assert.deepEqual(themeTokenProblems([{ ...SEEN, error: "Execution context was destroyed" }]), [
    "theme tokens: the instructions could not be read to check the component token --educates-page-background: Execution context was destroyed",
  ]);
});
