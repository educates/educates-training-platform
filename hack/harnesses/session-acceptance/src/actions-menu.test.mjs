import assert from "node:assert/strict";
import { test } from "node:test";
import { actionsMenuLines, actionsMenuProblems } from "./actions-menu.mjs";

// What the check observes of a dashboard whose menu of actions opens on a
// click and closes again each way, when everything is as it should be.
function asExpected() {
  return {
    label: "More actions",
    tooltip: "More actions",
    closings: [
      { by: "pressing Escape", opened: true, tooltipOverMenu: null, closed: true },
      { by: "a click outside the menu", opened: true, tooltipOverMenu: null, closed: true },
      { by: "a click on its item Open Instructions", opened: true, tooltipOverMenu: null, closed: true, item: "Open Instructions", windowOpened: "/workshop/" },
    ],
  };
}

test("a menu of actions that opens on a click and closes on Escape, on a click outside it and on an item is no problem", () => {
  assert.deepEqual(actionsMenuProblems(asExpected()), []);
});

test("a menu that stays open after Escape, a click outside it or a click on an item is a problem each", () => {
  const check = asExpected();
  for (const closing of check.closings) closing.closed = false;

  assert.deepEqual(actionsMenuProblems(check), [
    "actions menu: the menu stays open after pressing Escape",
    "actions menu: the menu stays open after a click outside the menu",
    "actions menu: the menu stays open after a click on its item Open Instructions",
  ]);
});

test("a click on the button that opens no menu leaves that way of closing it unchecked", () => {
  const check = asExpected();
  check.closings[1] = { by: "a click outside the menu", opened: false, tooltipOverMenu: null, closed: true };

  assert.deepEqual(actionsMenuProblems(check), ["actions menu: clicking the bar's button did not open the menu, before a click outside the menu"]);
});

test("an item that opens no window is a problem, and a menu with no item opening one is another", () => {
  const nothing = asExpected();
  nothing.closings[2].windowOpened = null;
  const noItem = asExpected();
  noItem.closings[2] = { by: "a click on an item", opened: true, tooltipOverMenu: null, missing: true };

  assert.deepEqual(actionsMenuProblems(nothing), ["actions menu: a click on its item Open Instructions opened no window"]);
  assert.deepEqual(actionsMenuProblems(noItem), ["actions menu: the menu has no item opening a window to click"]);
});

test("the button's tooltip and label are its own, and its tooltip stays off the open menu", () => {
  const check = asExpected();
  check.tooltip = null;
  check.label = null;
  check.closings[0].tooltipOverMenu = "More actions";
  check.closings[1].tooltipOverMenu = "More actions";

  assert.deepEqual(actionsMenuProblems(check), [
    'actions menu: the bar\'s button shows the tooltip null, not "More actions"',
    'actions menu: the bar\'s button has the label null, not "More actions"',
    'actions menu: the bar\'s button shows its tooltip "More actions" over the open menu',
  ]);
});

test("a check that stopped early is a problem of its own", () => {
  assert.deepEqual(actionsMenuProblems({ closings: [], error: "No element found for selector: #actions-dropdown" }), [
    "actions menu: could not be checked to the end: No element found for selector: #actions-dropdown",
  ]);
});

test("the report says how the menu closed, or counts its problems", () => {
  const failed = asExpected();
  failed.closings[0].closed = false;

  assert.deepEqual(actionsMenuLines(asExpected()), [
    "- Actions menu: opened on a click, and closed on pressing Escape, a click outside the menu and a click on its item Open Instructions",
  ]);
  assert.deepEqual(actionsMenuLines(failed), ["- Actions menu: 1 problem, among the fixture's problems"]);
});
