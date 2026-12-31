// The check that the menu of actions in the workshop dashboard's bar, behind
// the button with the bars icon, opens on a click on its button and closes
// again on Escape, on a click outside it and on a click on one of its items,
// and that its button keeps its tooltip and label.

import { sleep } from "./timing.mjs";
import { shownTooltip } from "./tooltips.mjs";

const BUTTON = "#actions-dropdown";
const MENU = "#actions-dropdown ~ .dropdown-menu";

// The item the check clicks, one opening a page in a window of its own, such
// as Open Instructions.
const ITEM = `${MENU} .open-window`;

// The button's tooltip, which is also its label for screen readers.
const TOOLTIP = "More actions";

// actionsMenuProblems lists what a check found of the menu not opening or
// not closing, or of its button's tooltip or label, a problem each.
export function actionsMenuProblems(check) {
  const problems = [];
  if (check.tooltip !== undefined && check.tooltip !== TOOLTIP) problems.push(`the bar's button shows the tooltip ${JSON.stringify(check.tooltip)}, not ${JSON.stringify(TOOLTIP)}`);
  if (check.label !== undefined && check.label !== TOOLTIP) problems.push(`the bar's button has the label ${JSON.stringify(check.label)}, not ${JSON.stringify(TOOLTIP)}`);
  const over = check.closings.find((c) => c.tooltipOverMenu);
  if (over) problems.push(`the bar's button shows its tooltip ${JSON.stringify(over.tooltipOverMenu)} over the open menu`);
  for (const c of check.closings) {
    if (!c.opened) problems.push(`clicking the bar's button did not open the menu, before ${c.by}`);
    else if (c.missing) problems.push("the menu has no item opening a window to click");
    else {
      if (!c.closed) problems.push(`the menu stays open after ${c.by}`);
      if (c.item !== undefined && !c.windowOpened) problems.push(`${c.by} opened no window`);
    }
  }
  if (check.error) problems.push(`could not be checked to the end: ${check.error}`);
  return problems.map((p) => `actions menu: ${p}`);
}

// actionsMenuLines reports what the check found, in a line for the
// fixture's section of the report.
export function actionsMenuLines(check) {
  const problems = actionsMenuProblems(check).length;
  if (problems) return [`- Actions menu: ${problems} problem${problems === 1 ? "" : "s"}, among the fixture's problems`];
  const ways = check.closings.map((c) => c.by);
  return [`- Actions menu: opened on a click, and closed on ${ways.slice(0, -1).join(", ")} and ${ways.at(-1)}`];
}

function menuIsOpen(menu) {
  return !!document.querySelector(menu)?.classList.contains("show");
}

// openMenu rests the pointer on the button and clicks it, as the workshop
// user does, and returns whether the menu opened, and the text of the
// tooltip shown over it once the tooltip's delay has passed, or null for
// none.
async function openMenu(page) {
  await page.hover(BUTTON);
  await sleep(200);
  await page.click(BUTTON);
  const opened = await page
    .waitForFunction(menuIsOpen, { timeout: 5000 }, MENU)
    .then(() => true)
    .catch(() => false);
  await sleep(800);
  return { opened, tooltipOverMenu: await shownTooltip(page) };
}

// closed waits up to three seconds for the menu to close, and returns
// whether it did.
function closed(page) {
  return page
    .waitForFunction((menu) => !document.querySelector(menu)?.classList.contains("show"), { timeout: 3000 }, MENU)
    .then(() => true)
    .catch(() => false);
}

// outsidePoint returns a point of the dashboard's own page, outside the
// menu, its button and any frame, such as the body's margin at its top left
// corner, whose click reaches the page as a click outside the menu.
function outsidePoint(page) {
  return page.evaluate(() => {
    const controls = document.getElementById("workarea-controls")?.getBoundingClientRect();
    const candidates = [{ x: 1, y: 1 }, ...(controls ? [{ x: controls.left - 8, y: controls.top + controls.height / 2 }] : [])];
    for (const point of candidates) {
      const el = document.elementFromPoint(point.x, point.y);
      if (el && el.tagName !== "IFRAME" && !el.closest("a, button, .dropdown-menu, .terminal")) return point;
    }
    return null;
  });
}

// leave moves the pointer off the bar and waits for any tooltip to fade.
async function leave(page) {
  await page.mouse.move(1000, 600);
  await sleep(400);
}

// closeByEscape presses Escape with the menu open.
async function closeByEscape(page) {
  await page.keyboard.press("Escape");
  return { closed: await closed(page) };
}

// closeByClickOutside clicks the dashboard's page outside the menu.
async function closeByClickOutside(page) {
  const point = await outsidePoint(page);
  if (!point) throw new Error("the dashboard shows no point outside the menu, its button and its frames to click");
  await page.mouse.click(point.x, point.y);
  return { closed: await closed(page) };
}

// closeByItem clicks the menu's first item opening a window, with the
// page's window.open recording the URL it is given in place of opening it,
// and returns the item's text and the URL.
async function closeByItem(page) {
  const item = await page.$(ITEM);
  if (!item) return { missing: true };
  const text = (await item.evaluate((el) => el.textContent)).trim();
  await page.evaluate(() => {
    window.sessionAcceptanceWindowOpen = window.open;
    window.sessionAcceptanceOpened = null;
    window.open = (url) => {
      window.sessionAcceptanceOpened = String(url);
      return null;
    };
  });
  try {
    await item.click();
    return { by: `a click on its item ${text}`, item: text, closed: await closed(page), windowOpened: await page.evaluate(() => window.sessionAcceptanceOpened) };
  } finally {
    await page.evaluate(() => {
      window.open = window.sessionAcceptanceWindowOpen;
    });
  }
}

// The ways the check closes the menu, each opened afresh.
const CLOSINGS = [
  { by: "pressing Escape", close: closeByEscape },
  { by: "a click outside the menu", close: closeByClickOutside },
  { by: "a click on an item", close: closeByItem },
];

// checkActionsMenu reads the button's label and the tooltip it shows under
// the pointer, then opens the menu and closes it each way in turn, on the
// dashboard the walk left. It returns what it read, and why it stopped if it
// stopped early.
export async function checkActionsMenu(page, log) {
  const check = { closings: [] };
  try {
    await leave(page);
    check.label = await page.$eval(BUTTON, (b) => b.getAttribute("aria-label"));
    await page.hover(BUTTON);
    await sleep(1000);
    check.tooltip = await shownTooltip(page);
    await leave(page);
    for (const { by, close } of CLOSINGS) {
      const closing = { by, ...(await openMenu(page)) };
      check.closings.push(closing);
      if (!closing.opened) continue;
      Object.assign(closing, await close(page));
      if (!closing.closed) await page.click(BUTTON).catch(() => {});
      await leave(page);
    }
  } catch (e) {
    check.error = String(e.message || e).slice(0, 200);
  } finally {
    log("actions-menu", check);
  }
  return check;
}

// actionsMenuStep checks the menu of actions of a fixture that asks for it,
// on the walk's page, into the fixture's result.
export async function actionsMenuStep({ fixture, page, result, log, say }) {
  if (!fixture.actionsMenu) return;
  say("opening the menu of actions in the dashboard's bar, and closing it each way");
  result.actionsMenu = await checkActionsMenu(page, log);
  result.problems.push(...actionsMenuProblems(result.actionsMenu));
}
