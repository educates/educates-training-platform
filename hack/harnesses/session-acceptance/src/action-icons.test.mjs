import assert from "node:assert/strict";
import { test } from "node:test";
import { actionIconLines, actionIconProblems, readActionIconChecks } from "./action-icons.mjs";

test("a fixture checks no action icons unless it names pages", () => {
  assert.deepEqual(readActionIconChecks(undefined), []);
});

test("the icon checks of a page are read by its slug, with the commands the copy icons copy", () => {
  const checks = readActionIconChecks({
    "01-action-icons": {
      copy: { "Terminal: Execute command in terminal 1": "echo one" },
      run: ["Terminal: Execute command in terminal 1"],
      tooltips: { "Workshop: Copy text to paste buffer": "Copy to the clipboard" },
      sections: ["Section: More commands"],
    },
    "02-legacy-fences": {
      copy: { "Terminal: Execute command in all terminals": "echo all" },
    },
  });
  assert.deepEqual(checks, [
    {
      page: "01-action-icons",
      copy: [{ title: "Terminal: Execute command in terminal 1", command: "echo one" }],
      run: ["Terminal: Execute command in terminal 1"],
      tooltips: [{ title: "Workshop: Copy text to paste buffer", tooltip: "Copy to the clipboard" }],
      sections: ["Section: More commands"],
    },
    {
      page: "02-legacy-fences",
      copy: [{ title: "Terminal: Execute command in all terminals", command: "echo all" }],
      run: [],
      tooltips: [],
      sections: [],
    },
  ]);
});

test("icon checks that are not a mapping of pages, titles and texts are refused, naming where", () => {
  assert.throws(() => readActionIconChecks(["01-action-icons"]), /actionIcons must map page slugs/);
  assert.throws(() => readActionIconChecks({ "01-action-icons": "copy" }), /actionIcons\["01-action-icons"\] must map/);
  assert.throws(() => readActionIconChecks({ "01-action-icons": { copy: ["echo one"] } }), /actionIcons\["01-action-icons"\]\.copy must map action titles to the commands/);
  assert.throws(() => readActionIconChecks({ "01-action-icons": { copy: { "Terminal: Execute command in terminal 1": 1 } } }), /\.copy\["Terminal: Execute command in terminal 1"\] must be/);
  assert.throws(() => readActionIconChecks({ "01-action-icons": { run: "Terminal: Execute command in terminal 1" } }), /\.run must list action titles/);
  assert.throws(() => readActionIconChecks({ "01-action-icons": { tooltips: { "Workshop: Copy text to paste buffer": null } } }), /\.tooltips\["Workshop: Copy text to paste buffer"\] must be/);
  assert.throws(() => readActionIconChecks({ "01-action-icons": { sections: [""] } }), /\.sections must list action titles/);
  assert.throws(() => readActionIconChecks({ "01-action-icons": { copies: {} } }), /actionIcons\["01-action-icons"\] has no key copies/);
});

// What the check observes of a page whose icons all behave as they should.
function asExpected() {
  return {
    page: "01-action-icons",
    copyIcons: { expected: ["Terminal: Execute command in terminal 1"], observed: ["Terminal: Execute command in terminal 1"] },
    copies: [
      {
        title: "Terminal: Execute command in terminal 1",
        command: "echo one",
        observed: {
          button: true,
          label: "Copy to the clipboard",
          tooltip: "Copy to the clipboard",
          copied: { via: "writeText", text: "echo one" },
          copiedTooltip: "Copied",
          check: true,
          result: "not run",
          laterTooltip: "Copy to the clipboard",
          keyboard: { focused: true, tooltip: "Copy to the clipboard", below: false, blurred: null, escaped: null },
        },
      },
    ],
    tooltips: [
      {
        title: "Workshop: Copy text to paste buffer",
        expected: "Copy to the clipboard",
        observed: {
          button: true,
          label: "Copy to the clipboard",
          tooltip: "Copy to the clipboard",
          keyboard: { focused: true, tooltip: "Copy to the clipboard", below: false, blurred: null, escaped: null },
        },
      },
    ],
    runs: [
      {
        title: "Terminal: Execute command in terminal 1",
        observed: {
          button: true,
          tooltip: "Run the action",
          result: "success",
          executedTooltip: "Action executed",
          label: "Action executed",
          restoredTooltip: "Action executed",
        },
      },
    ],
    sections: [
      {
        title: "Section: More commands",
        observed: {
          button: true,
          tooltip: "Show the section",
          expanded: "false",
          contentShown: true,
          shownTooltip: "Hide the section",
          shownLabel: "Hide the section",
          shownExpanded: "true",
        },
      },
    ],
  };
}

test("icons that show the copy icon where expected, copy, run and say so pass", () => {
  assert.deepEqual(actionIconProblems([asExpected()]), []);
});

test("a copy icon missing from an action, or on one that should have none, is a problem naming the page and the action", () => {
  const page = asExpected();
  page.copyIcons = {
    expected: ["Terminal: Execute command in terminal 1", "Terminal: Execute command in all terminals"],
    observed: ["Terminal: Execute command in terminal 1", "Terminal: Execute command in terminal 2"],
  };
  assert.deepEqual(actionIconProblems([page]), [
    "action icons: Terminal: Execute command in all terminals on 01-action-icons has no copy icon",
    "action icons: Terminal: Execute command in terminal 2 on 01-action-icons has a copy icon, which it should not",
  ]);
});

test("a copy icon that copies something else, says otherwise or runs the action is a problem for each", () => {
  const page = asExpected();
  Object.assign(page.copies[0].observed, {
    label: null,
    tooltip: "Copy",
    copied: { via: "copy event", text: "echo two" },
    copiedTooltip: "Copy to the clipboard",
    check: false,
    result: "success",
    laterTooltip: "Copied",
  });
  assert.deepEqual(actionIconProblems([page]), [
    'action icons: the copy icon of Terminal: Execute command in terminal 1 on 01-action-icons has no label, not "Copy to the clipboard"',
    'action icons: the copy icon of Terminal: Execute command in terminal 1 on 01-action-icons showed the tooltip "Copy", not "Copy to the clipboard"',
    'action icons: the copy icon of Terminal: Execute command in terminal 1 on 01-action-icons copied "echo two", not "echo one"',
    'action icons: the copy icon of Terminal: Execute command in terminal 1 on 01-action-icons showed the tooltip "Copy to the clipboard" after the copy, not "Copied"',
    "action icons: the copy icon of Terminal: Execute command in terminal 1 on 01-action-icons showed no check after the copy",
    "action icons: the copy icon of Terminal: Execute command in terminal 1 on 01-action-icons ran the action, which then showed success",
    'action icons: the copy icon of Terminal: Execute command in terminal 1 on 01-action-icons showed the tooltip "Copied" a moment after the copy, not "Copy to the clipboard"',
  ]);
});

test("a copy icon that put nothing on the clipboard, or is not a button, is a problem", () => {
  const page = asExpected();
  Object.assign(page.copies[0].observed, { copied: null, button: false });
  assert.deepEqual(actionIconProblems([page]), [
    "action icons: the copy icon of Terminal: Execute command in terminal 1 on 01-action-icons is not a button",
    "action icons: the copy icon of Terminal: Execute command in terminal 1 on 01-action-icons put nothing on the clipboard",
  ]);
});

test("a run icon whose action does not succeed, or whose tooltip does not follow it, is a problem for each", () => {
  const page = asExpected();
  Object.assign(page.runs[0].observed, {
    tooltip: "Action executed",
    result: "failure",
    executedTooltip: "Action failed",
    label: "Action failed",
    restoredTooltip: null,
  });
  assert.deepEqual(actionIconProblems([page]), [
    'action icons: the run icon of Terminal: Execute command in terminal 1 on 01-action-icons showed the tooltip "Action executed" before the run, not "Run the action"',
    "action icons: the run icon of Terminal: Execute command in terminal 1 on 01-action-icons ran the action, which then showed failure, not success",
    'action icons: the run icon of Terminal: Execute command in terminal 1 on 01-action-icons showed the tooltip "Action failed" after the run, not "Action executed"',
    'action icons: the run icon of Terminal: Execute command in terminal 1 on 01-action-icons has the label "Action failed" after the run, not "Action executed"',
    'action icons: the run icon of Terminal: Execute command in terminal 1 on 01-action-icons showed no tooltip once the page loaded again, not "Action executed"',
  ]);
});

test("a section's chevron that does not show the section, or does not say whether it shows, is a problem for each", () => {
  const page = asExpected();
  Object.assign(page.sections[0].observed, {
    tooltip: "Run the action",
    expanded: null,
    contentShown: false,
    shownTooltip: "Show the section",
    shownLabel: "Action executed",
    shownExpanded: "false",
  });
  assert.deepEqual(actionIconProblems([page]), [
    'action icons: the chevron of Section: More commands on 01-action-icons showed the tooltip "Run the action" while the section was hidden, not "Show the section"',
    'action icons: the chevron of Section: More commands on 01-action-icons has no aria-expanded while the section was hidden, not "false"',
    "action icons: the chevron of Section: More commands on 01-action-icons did not show the section",
    'action icons: the chevron of Section: More commands on 01-action-icons showed the tooltip "Show the section" once the section showed, not "Hide the section"',
    'action icons: the chevron of Section: More commands on 01-action-icons has the label "Action executed" once the section showed, not "Hide the section"',
    'action icons: the chevron of Section: More commands on 01-action-icons has aria-expanded "false" once the section showed, not "true"',
  ]);
});

test("an icon whose tooltip or label is not the one expected is a problem", () => {
  const page = asExpected();
  page.tooltips[0].observed = { button: true, label: "Run the action", tooltip: "Run the action" };
  assert.deepEqual(actionIconProblems([page]), [
    'action icons: the icon of Workshop: Copy text to paste buffer on 01-action-icons has the label "Run the action", not "Copy to the clipboard"',
    'action icons: the icon of Workshop: Copy text to paste buffer on 01-action-icons showed the tooltip "Run the action", not "Copy to the clipboard"',
  ]);
});

test("an icon the Tab key doesn't reach, or whose tooltip doesn't show on keyboard focus or stays after blur or Escape, is a problem", () => {
  const page = asExpected();
  page.copies[0].observed.keyboard = { focused: true, tooltip: null, below: null, blurred: null, escaped: "Copy to the clipboard" };
  page.tooltips[0].observed.keyboard = { focused: false, tooltip: null, below: null, blurred: null, escaped: null };
  assert.deepEqual(actionIconProblems([page]), [
    "action icons: the copy icon of Terminal: Execute command in terminal 1 on 01-action-icons shows no tooltip when the Tab key brings keyboard focus to it",
    'action icons: the copy icon of Terminal: Execute command in terminal 1 on 01-action-icons keeps its tooltip "Copy to the clipboard" after Escape',
    "action icons: the Tab key brought no keyboard focus to the icon of Workshop: Copy text to paste buffer on 01-action-icons",
  ]);
});

test("a page or an action the check could not look at is a problem saying why", () => {
  const page = asExpected();
  page.runs[0].observed = { error: "no action titled Terminal: Execute command in terminal 1" };
  assert.deepEqual(actionIconProblems([page, { page: "02-legacy-fences", error: "the page did not load" }]), [
    "action icons: the run icon of Terminal: Execute command in terminal 1 on 01-action-icons was not checked: no action titled Terminal: Execute command in terminal 1",
    "action icons: 02-legacy-fences was not checked: the page did not load",
  ]);
});

test("the report says what each icon checked showed and did", () => {
  assert.deepEqual(actionIconLines([asExpected(), { page: "02-legacy-fences", error: "the page did not load" }]), [
    "- Action icons on 01-action-icons: copy icons on Terminal: Execute command in terminal 1",
    '- Copy icon of Terminal: Execute command in terminal 1: copied "echo one" through writeText, tooltips "Copy to the clipboard", "Copied", "Copy to the clipboard", on the Tab key "Copy to the clipboard", the action not run, as expected',
    '- Icon of Workshop: Copy text to paste buffer: tooltip "Copy to the clipboard", on the Tab key "Copy to the clipboard", as expected',
    '- Run icon of Terminal: Execute command in terminal 1: success, tooltips "Run the action", "Action executed", "Action executed" once the page loaded again, as expected',
    '- Chevron of Section: More commands: the section shown, tooltips "Show the section", "Hide the section", aria-expanded false, true, as expected',
    "- Action icons on 02-legacy-fences: not checked: the page did not load",
  ]);
});
