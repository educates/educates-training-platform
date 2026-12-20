// The check that the tooltips of the buttons of the workshop dashboard's bar
// open below their buttons, covering no other button of the bar, both when
// the pointer rests on a button and when the Tab key brings keyboard focus
// to it, that focus leaving the button and Escape hide a tooltip, and that a
// click on a button leaves its tooltip up no longer than the pointer rests
// on it.

import { sleep } from "./timing.mjs";
import { keyboardTooltip, readButtonTooltip, waitForButtonTooltip } from "./tooltips.mjs";

// The buttons of the bar with a tooltip: the toggle of the instructions'
// panel and the buttons at the bar's right, the colour mode menu's and the
// menu of actions' among them.
const BAR_BUTTONS = "#workshop-panel-toggle-button, #workarea-controls button";

// The button the check clicks, which reloads the current tab.
const CLICKED = "refresh-button";

function quoted(text) {
  return JSON.stringify(text);
}

// keyboardTooltipProblems says what a button, named by what, did wrong when
// the Tab key brought keyboard focus to it, given the tooltip it shows under
// the pointer, or null to take any: a problem each. With checkBelow, its
// tooltip has to open below it.
export function keyboardTooltipProblems(what, k, expected, { checkBelow = false } = {}) {
  if (!k.focused) return [`the Tab key brought no keyboard focus to ${what}`];
  const problems = [];
  if (k.tooltip === null) problems.push(`${what} shows no tooltip when the Tab key brings keyboard focus to it`);
  else if (expected !== null && k.tooltip !== expected) problems.push(`${what} shows the tooltip ${quoted(k.tooltip)} on keyboard focus, not its own ${quoted(expected)}`);
  else if (checkBelow && !k.below) problems.push(`${what} opens its tooltip ${quoted(k.tooltip)} on keyboard focus elsewhere than below it`);
  if (k.blurred !== null) problems.push(`${what} keeps its tooltip ${quoted(k.blurred)} once keyboard focus has left it`);
  if (k.escaped !== null) problems.push(`${what} keeps its tooltip ${quoted(k.escaped)} after Escape`);
  return problems;
}

// barTooltipProblems lists what the check found of the bar's tooltips
// opening elsewhere than below their buttons, over another button, not on
// keyboard focus, or staying up, a problem each.
export function barTooltipProblems(check) {
  const problems = [];
  for (const b of check.buttons) {
    const what = `the button ${b.id}`;
    const h = b.hover;
    if (h.tooltip === null) problems.push(`${what} shows no tooltip under the pointer`);
    else {
      if (!h.below) problems.push(`${what} opens its tooltip ${quoted(h.tooltip)} under the pointer elsewhere than below it`);
      for (const other of h.covers) problems.push(`${what} opens its tooltip ${quoted(h.tooltip)} under the pointer over the button ${other}`);
    }
    if (b.keyboard) problems.push(...keyboardTooltipProblems(what, b.keyboard, h.tooltip, { checkBelow: true }));
  }
  if (check.click?.tooltip) problems.push(`a click on the button ${check.click.id} leaves its tooltip ${quoted(check.click.tooltip)} up once the pointer has left it`);
  if (check.error) problems.push(`could not be checked to the end: ${check.error}`);
  return problems.map((p) => `bar tooltips: ${p}`);
}

// barTooltipLines reports what the check found, in a line for the fixture's
// section of the report.
export function barTooltipLines(check) {
  const problems = barTooltipProblems(check).length;
  if (problems) return [`- Bar tooltips: ${problems} problem${problems === 1 ? "" : "s"}, among the fixture's problems`];
  const ids = check.buttons.map((b) => b.id);
  const named = ids.length > 1 ? `${ids.slice(0, -1).join(", ")} and ${ids.at(-1)}` : ids.join("");
  return [`- Bar tooltips: ${named} opened their tooltips below them under the pointer and on the Tab key, which blur and Escape hid, and a click left none up`];
}

// leave moves the pointer off the bar and waits for any tooltip to fade.
async function leave(page) {
  await page.mouse.move(1000, 600);
  await sleep(400);
}

// checkBarTooltips reads, for each button of the bar that shows, the tooltip
// it shows under the pointer and where it opens, then what keyboardTooltip
// reads of it. It then clicks the refresh button, moves the pointer away,
// and reads whether its tooltip stays up. It works on the dashboard the walk
// left, and returns what it read, and why it stopped if it stopped early.
export async function checkBarTooltips(page, log) {
  const check = { buttons: [] };
  try {
    await leave(page);
    for (const button of await page.$$(BAR_BUTTONS)) {
      const id = await button.evaluate((el) => (el.checkVisibility() && el.getBoundingClientRect().width > 0 ? el.id : null));
      if (!id) continue;
      await button.hover();
      const hover = (await waitForButtonTooltip(button, 3000, BAR_BUTTONS)) ?? { tooltip: null, below: null, covers: [] };
      await leave(page);
      check.buttons.push({ id, hover, keyboard: await keyboardTooltip(page, button) });
      await leave(page);
    }
    const clicked = await page.$(`#${CLICKED}`);
    if (clicked) {
      await clicked.hover();
      await sleep(800);
      await clicked.click();
      await leave(page);
      await sleep(400);
      check.click = { id: CLICKED, tooltip: (await readButtonTooltip(clicked))?.tooltip ?? null };
    }
  } catch (e) {
    check.error = String(e.message || e).slice(0, 200);
  } finally {
    await page.evaluate(() => document.activeElement?.blur()).catch(() => {});
    log("bar-tooltips", check);
  }
  return check;
}

// barTooltipsStep checks the bar's tooltips of a fixture that asks for it,
// on the walk's page, into the fixture's result.
export async function barTooltipsStep({ fixture, page, result, log, say }) {
  if (!fixture.barTooltips) return;
  say("resting the pointer on each button of the dashboard's bar, and bringing keyboard focus to it with the Tab key");
  result.barTooltips = await checkBarTooltips(page, log);
  result.problems.push(...barTooltipProblems(result.barTooltips));
}
