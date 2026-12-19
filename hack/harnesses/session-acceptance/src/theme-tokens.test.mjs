import assert from "node:assert/strict";
import { test } from "node:test";
import { VERSION_3, VERSION_4 } from "./platforms.mjs";
import { THEME_PROPERTY, themeFiles } from "./theme.mjs";
import { THEME_TOKEN_CHECKS, themeTokenChecksApply, themeTokenProblems } from "./theme-tokens.mjs";

test("the run's theme sets the accent role token in the dashboard's and the instructions' style sheets, and keeps the run's marker", () => {
  const files = themeFiles("run-1");
  for (const name of ["workshop-dashboard.css", "workshop-instructions.css"]) {
    assert.match(files[name], /--educates-color-accent:\s*#a0522d;/, name);
  }
  assert.match(files["workshop-dashboard.css"], new RegExp(`${THEME_PROPERTY}: "run-1"`));
  assert.match(files["training-portal.css"], new RegExp(`${THEME_PROPERTY}: "run-1"`));
});

test("the run's theme sets the instructions' page background component token, and styles Educates' own classes in both style sheets", () => {
  const files = themeFiles("run-1");
  assert.match(files["workshop-instructions.css"], /--educates-page-background:\s*#f0fff0;/);
  assert.match(files["workshop-instructions.css"], /\.header\.page-navbar\.bg-primary\s*\{\s*background-color:\s*#2f4f4f\s*!important;/);
  assert.match(files["workshop-dashboard.css"], /div#terminate-session-dialog\s*\{\s*background-color:\s*#2f4f4f;/);
});

test("the run's theme leaves the ink and line role tokens unset, and has a rule reading each in both style sheets", () => {
  const files = themeFiles("run-1");
  for (const name of ["workshop-dashboard.css", "workshop-instructions.css"]) {
    for (const role of ["ink", "line"]) {
      assert.doesNotMatch(files[name], new RegExp(`--educates-color-${role}:`), name);
      assert.match(
        files[name],
        new RegExp(`\\.session-acceptance-reads-color-${role}\\s*\\{\\s*background-color:\\s*var\\(--educates-color-${role}\\);\\s*\\}`),
        name,
      );
    }
  }
});

test("the harness checks in the dashboard and the instructions that the theme's rules reading ink and line get Educates' values, #212529 and #dee2e6", () => {
  const read = THEME_TOKEN_CHECKS.filter((c) => c.probe).map(({ page, selector, property, expected }) => ({ page, selector, property, expected }));
  assert.deepEqual(read, [
    { page: "dashboard", selector: ".session-acceptance-reads-color-ink", property: "background-color", expected: "rgb(33, 37, 41)" },
    { page: "dashboard", selector: ".session-acceptance-reads-color-line", property: "background-color", expected: "rgb(222, 226, 230)" },
    { page: "instructions", selector: ".session-acceptance-reads-color-ink", property: "background-color", expected: "rgb(33, 37, 41)" },
    { page: "instructions", selector: ".session-acceptance-reads-color-line", property: "background-color", expected: "rgb(222, 226, 230)" },
  ]);
});

test("a theme's rule reading a role token Educates leaves undeclared, which shows no colour, is a problem naming the token and Educates' value", () => {
  const ink = THEME_TOKEN_CHECKS.find((c) => c.probe && c.page === "dashboard" && c.selector.endsWith("-ink"));
  assert.deepEqual(themeTokenProblems([{ ...ink, actual: "rgba(0, 0, 0, 0)" }]), [
    "theme tokens: the dashboard's element the theme's rule colours with --educates-color-ink (.session-acceptance-reads-color-ink) does not follow Educates' value of the role token --educates-color-ink, which the theme leaves unset: its background-color is rgba(0, 0, 0, 0), not rgb(33, 37, 41)",
  ]);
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
  expected: "rgb(240, 255, 240)",
};

test("an element showing the colour its token or the theme's rule gives it is no problem", () => {
  assert.deepEqual(themeTokenProblems([{ ...SEEN, actual: "rgb(240, 255, 240)" }]), []);
});

test("an element showing another colour than its token or the theme's rule gives it is a problem naming the page, the element and both colours", () => {
  assert.deepEqual(themeTokenProblems([{ ...SEEN, actual: "rgb(250, 250, 250)" }]), [
    "theme tokens: the instructions' page (.page-content) does not follow the component token --educates-page-background: its background-color is rgb(250, 250, 250), not rgb(240, 255, 240)",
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
