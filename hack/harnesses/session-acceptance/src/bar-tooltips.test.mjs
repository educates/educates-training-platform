import assert from "node:assert/strict";
import { test } from "node:test";
import { barTooltipLines, barTooltipProblems, keyboardTooltipProblems } from "./bar-tooltips.mjs";

// What the check observes of a button of the bar whose tooltip opens below
// it, under the pointer and on keyboard focus, and hides on blur and Escape.
function button(id, tooltip) {
  return {
    id,
    hover: { tooltip, below: true, covers: [] },
    keyboard: { focused: true, tooltip, below: true, blurred: null, escaped: null },
  };
}

// What the check observes of a bar whose tooltips all behave.
function asExpected() {
  return {
    buttons: [button("refresh-button", "Reload the current tab"), button("color-mode-button", "Light or dark mode"), button("actions-dropdown", "More actions")],
    click: { id: "refresh-button", tooltip: null },
  };
}

test("a bar whose tooltips open below their buttons, on hover and on Tab, and go on blur, Escape and after a click, is no problem", () => {
  assert.deepEqual(barTooltipProblems(asExpected()), []);
});

test("a tooltip opening beside or above its button, or over another button, is a problem each", () => {
  const check = asExpected();
  check.buttons[2].hover = { tooltip: "More actions", below: false, covers: ["fullscreen-button"] };

  assert.deepEqual(barTooltipProblems(check), [
    'bar tooltips: the button actions-dropdown opens its tooltip "More actions" under the pointer elsewhere than below it',
    'bar tooltips: the button actions-dropdown opens its tooltip "More actions" under the pointer over the button fullscreen-button',
  ]);
});

test("a button showing no tooltip under the pointer is a problem", () => {
  const check = asExpected();
  check.buttons[0].hover = { tooltip: null, below: null, covers: [] };

  assert.deepEqual(barTooltipProblems(check), ["bar tooltips: the button refresh-button shows no tooltip under the pointer"]);
});

test("a button the Tab key doesn't reach, or which then shows no tooltip, or another one, is a problem", () => {
  const unreached = asExpected();
  unreached.buttons[1].keyboard = { focused: false, tooltip: null, below: null, blurred: null, escaped: null };
  const silent = asExpected();
  silent.buttons[1].keyboard.tooltip = null;
  silent.buttons[1].keyboard.below = null;
  const other = asExpected();
  other.buttons[1].keyboard.tooltip = "More actions";

  assert.deepEqual(barTooltipProblems(unreached), ["bar tooltips: the Tab key brought no keyboard focus to the button color-mode-button"]);
  assert.deepEqual(barTooltipProblems(silent), ["bar tooltips: the button color-mode-button shows no tooltip when the Tab key brings keyboard focus to it"]);
  assert.deepEqual(barTooltipProblems(other), [
    'bar tooltips: the button color-mode-button shows the tooltip "More actions" on keyboard focus, not its own "Light or dark mode"',
  ]);
});

test("a tooltip shown on keyboard focus that opens elsewhere than below, or stays after blur or Escape, is a problem each", () => {
  const check = asExpected();
  Object.assign(check.buttons[0].keyboard, { below: false, blurred: "Reload the current tab", escaped: "Reload the current tab" });

  assert.deepEqual(barTooltipProblems(check), [
    'bar tooltips: the button refresh-button opens its tooltip "Reload the current tab" on keyboard focus elsewhere than below it',
    'bar tooltips: the button refresh-button keeps its tooltip "Reload the current tab" once keyboard focus has left it',
    'bar tooltips: the button refresh-button keeps its tooltip "Reload the current tab" after Escape',
  ]);
});

test("a tooltip a click leaves up, once the pointer has gone, is a problem", () => {
  const check = asExpected();
  check.click.tooltip = "Reload the current tab";

  assert.deepEqual(barTooltipProblems(check), ['bar tooltips: a click on the button refresh-button leaves its tooltip "Reload the current tab" up once the pointer has left it']);
});

test("a check that stopped early is a problem of its own", () => {
  assert.deepEqual(barTooltipProblems({ buttons: [], error: "No element found for selector: #refresh-button" }), [
    "bar tooltips: could not be checked to the end: No element found for selector: #refresh-button",
  ]);
});

test("keyboard focus problems of another kind of button name it as the caller does", () => {
  assert.deepEqual(keyboardTooltipProblems("the run icon of X", { focused: true, tooltip: "Run the action", below: null, blurred: null, escaped: "Run the action" }, "Run the action"), [
    'the run icon of X keeps its tooltip "Run the action" after Escape',
  ]);
});

test("the report says what the bar's tooltips did, or counts their problems", () => {
  const failed = asExpected();
  failed.click.tooltip = "Reload the current tab";

  assert.deepEqual(barTooltipLines(asExpected()), [
    "- Bar tooltips: refresh-button, color-mode-button and actions-dropdown opened their tooltips below them under the pointer and on the Tab key, which blur and Escape hid, and a click left none up",
  ]);
  assert.deepEqual(barTooltipLines(failed), ["- Bar tooltips: 1 problem, among the fixture's problems"]);
});
