import assert from "node:assert/strict";
import { test } from "node:test";
import { PORTAL_TOKEN_CHECKS } from "./portal-tokens.mjs";
import { THEME_PROPERTY, themeFiles } from "./theme.mjs";
import { themeTokenProblems } from "./theme-tokens.mjs";

test("the run's theme sets the accent role token in the portal's style sheet, and keeps the run's marker", () => {
  const css = themeFiles("run-1")["training-portal.css"];
  assert.match(css, /--educates-color-accent:\s*#a0522d;/);
  assert.match(css, new RegExp(`${THEME_PROPERTY}: "run-1"`));
});

test("the run's theme styles the portal's bar by Educates' classes with !important, as a theme written for those classes does", () => {
  const css = themeFiles("run-1")["training-portal.css"];
  assert.match(css, /\.navbar\.bg-dark\s*\{\s*background-color:\s*#2f4f4f\s*!important;/);
});

test("the run's theme leaves the ink and line role tokens unset in the portal's style sheet, and has a rule reading each", () => {
  const css = themeFiles("run-1")["training-portal.css"];
  for (const role of ["ink", "line"]) {
    assert.doesNotMatch(css, new RegExp(`--educates-color-${role}:`));
    assert.match(css, new RegExp(`\\.session-acceptance-reads-color-${role}\\s*\\{\\s*background-color:\\s*var\\(--educates-color-${role}\\);\\s*\\}`));
  }
});

test("the harness checks on the catalogue that the button starting a workshop takes the theme's accent, the bar the theme's rule, and the theme's rules reading ink and line Educates' #212529 and #dee2e6", () => {
  const checks = PORTAL_TOKEN_CHECKS.map(({ page, selector, property, expected, probe }) => ({ page, selector, property, expected, probe: !!probe }));
  assert.deepEqual(checks, [
    { page: "catalogue", selector: ".start-workshop", property: "background-color", expected: "rgb(160, 82, 45)", probe: false },
    { page: "catalogue", selector: "nav.navbar", property: "background-color", expected: "rgb(47, 79, 79)", probe: false },
    { page: "catalogue", selector: ".session-acceptance-reads-color-ink", property: "background-color", expected: "rgb(33, 37, 41)", probe: true },
    { page: "catalogue", selector: ".session-acceptance-reads-color-line", property: "background-color", expected: "rgb(222, 226, 230)", probe: true },
  ]);
});

test("a catalogue button showing Bootstrap's blue in place of the theme's accent is a problem naming the catalogue, the button and both colours", () => {
  const button = PORTAL_TOKEN_CHECKS.find((c) => c.selector === ".start-workshop");
  assert.deepEqual(themeTokenProblems([{ ...button, actual: "rgb(13, 110, 253)" }]), [
    "theme tokens: the catalogue's button starting a workshop (.start-workshop) does not follow the role token --educates-color-accent: its background-color is rgb(13, 110, 253), not rgb(160, 82, 45)",
  ]);
});

test("a catalogue listing no workshop to start is a problem", () => {
  const button = PORTAL_TOKEN_CHECKS.find((c) => c.selector === ".start-workshop");
  assert.deepEqual(themeTokenProblems([{ ...button, actual: null }]), [
    "theme tokens: the catalogue shows no button starting a workshop (.start-workshop) to check the role token --educates-color-accent on",
  ]);
});
