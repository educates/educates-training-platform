// The icons in the header of the actions of an instruction page: which
// actions have the copy icon, what it puts on the clipboard, the tooltips the
// icons show, and that an action's own icon runs it.

import { settledInstructionsFrame } from "./browser.mjs";
import { sleep } from "./timing.mjs";
import { isPlainObject } from "./validation.mjs";

const PAGE_KEYS = ["copy", "run", "tooltips", "sections"];

// The tooltips the icons show, and the labels they give screen readers.
export const TOOLTIPS = {
  copy: "Copy to the clipboard",
  copied: "Copied",
  run: "Run the action",
  executed: "Action executed",
  showSection: "Show the section",
  hideSection: "Hide the section",
};

// readActionIconChecks reads a fixture's actionIcons, which maps the slug of
// each page to the checks of its actions' icons, each action named by its
// title as the page shows it, prefix included:
//
// - copy maps the title of each action that has the copy icon to the command
//   the icon copies. No other action on the page may have one.
// - run lists the titles of actions whose icon is clicked to run them.
// - tooltips maps the title of an action to the tooltip its icon shows
//   before the action runs.
// - sections lists the titles of hidden sections whose chevron is clicked to
//   show them.
//
// It returns the checks as a list, a page each.
export function readActionIconChecks(value) {
  if (value === undefined) return [];
  if (!isPlainObject(value)) throw new Error("actionIcons must map page slugs to the checks of their actions' icons");
  return Object.entries(value).map(([page, checks]) => {
    const where = `actionIcons[${JSON.stringify(page)}]`;
    if (!isPlainObject(checks)) throw new Error(`${where} must map ${PAGE_KEYS.join(", ")} to the checks of the page's actions`);
    for (const key of Object.keys(checks)) {
      if (!PAGE_KEYS.includes(key)) throw new Error(`${where} has no key ${key}, only ${PAGE_KEYS.join(", ")}`);
    }
    return {
      page,
      copy: textsByTitle(checks.copy, `${where}.copy`, "the commands their copy icons copy").map(([title, command]) => ({ title, command })),
      run: titles(checks.run, `${where}.run`),
      tooltips: textsByTitle(checks.tooltips, `${where}.tooltips`, "the tooltips of their icons").map(([title, tooltip]) => ({ title, tooltip })),
      sections: titles(checks.sections, `${where}.sections`),
    };
  });
}

function textsByTitle(value, where, what) {
  if (value === undefined) return [];
  if (!isPlainObject(value)) throw new Error(`${where} must map action titles to ${what}`);
  return Object.entries(value).map(([title, text]) => {
    if (typeof text !== "string") throw new Error(`${where}[${JSON.stringify(title)}] must be a string, not ${JSON.stringify(text)}`);
    return [title, text];
  });
}

function titles(value, where) {
  if (value === undefined) return [];
  if (!Array.isArray(value) || !value.every((t) => typeof t === "string" && t)) throw new Error(`${where} must list action titles`);
  return value;
}

// actionIconProblems says, for each page checked, what of its icons was not
// as expected, a problem for each thing an icon got wrong.
export function actionIconProblems(results) {
  return results.flatMap((r) => pageProblems(r).map((p) => `action icons: ${p}`));
}

function pageProblems(r) {
  if (r.error) return [`${r.page} was not checked: ${r.error}`];
  const { expected, observed } = r.copyIcons;
  return [
    ...expected.filter((t) => !observed.includes(t)).map((t) => `${t} on ${r.page} has no copy icon`),
    ...observed.filter((t) => !expected.includes(t)).map((t) => `${t} on ${r.page} has a copy icon, which it should not`),
    ...r.copies.flatMap((c) => iconProblems(`the copy icon of ${c.title} on ${r.page}`, c.observed, () => copyProblems(c.command, c.observed))),
    ...r.tooltips.flatMap((t) => iconProblems(`the icon of ${t.title} on ${r.page}`, t.observed, () => tooltipProblems(t.expected, t.observed))),
    ...r.runs.flatMap((u) => iconProblems(`the run icon of ${u.title} on ${r.page}`, u.observed, () => runProblems(u.observed))),
    ...r.sections.flatMap((u) => iconProblems(`the chevron of ${u.title} on ${r.page}`, u.observed, () => sectionProblems(u.observed))),
  ];
}

function iconProblems(icon, observed, problems) {
  if (observed.error) return [`${icon} was not checked: ${observed.error}`];
  return [...(observed.button ? [] : ["is not a button"]), ...problems()].map((p) => `${icon} ${p}`);
}

function copyProblems(command, o) {
  return [
    ...differs(o.label, TOOLTIPS.copy, "has the label"),
    ...differs(o.tooltip, TOOLTIPS.copy, "showed the tooltip"),
    ...(o.copied === null ? ["put nothing on the clipboard"] : differs(o.copied.text, command, "copied")),
    ...differs(o.copiedTooltip, TOOLTIPS.copied, "showed the tooltip", "after the copy"),
    ...(o.check ? [] : ["showed no check after the copy"]),
    ...(o.result === "not run" ? [] : [`ran the action, which then showed ${o.result}`]),
    ...differs(o.laterTooltip, TOOLTIPS.copy, "showed the tooltip", "a moment after the copy"),
  ];
}

function tooltipProblems(expected, o) {
  return [...differs(o.label, expected, "has the label"), ...differs(o.tooltip, expected, "showed the tooltip")];
}

function runProblems(o) {
  return [
    ...differs(o.tooltip, TOOLTIPS.run, "showed the tooltip", "before the run"),
    ...(o.result === "success" ? [] : [`ran the action, which then showed ${o.result}, not success`]),
    ...differs(o.executedTooltip, TOOLTIPS.executed, "showed the tooltip", "after the run"),
    ...differs(o.label, TOOLTIPS.executed, "has the label", "after the run"),
    ...differs(o.restoredTooltip, TOOLTIPS.executed, "showed the tooltip", "once the page loaded again"),
  ];
}

function sectionProblems(o) {
  return [
    ...differs(o.tooltip, TOOLTIPS.showSection, "showed the tooltip", "while the section was hidden"),
    ...differs(o.expanded, "false", "has aria-expanded", "while the section was hidden"),
    ...(o.contentShown ? [] : ["did not show the section"]),
    ...differs(o.shownTooltip, TOOLTIPS.hideSection, "showed the tooltip", "once the section showed"),
    ...differs(o.shownLabel, TOOLTIPS.hideSection, "has the label", "once the section showed"),
    ...differs(o.shownExpanded, "true", "has aria-expanded", "once the section showed"),
  ];
}

// actionIconLines reports, for each page checked, which actions have the
// copy icon, and what each icon checked showed and did.
export function actionIconLines(results) {
  return results.flatMap((r) => {
    if (r.error) return [`- Action icons on ${r.page}: not checked: ${r.error}`];
    const verdict = (problems) => (problems.length ? "NOT as expected" : "as expected");
    const quoted = (...texts) => texts.map((t) => (t === null || t === undefined ? "none" : JSON.stringify(t))).join(", ");
    const lines = [`- Action icons on ${r.page}: copy icons on ${r.copyIcons.observed.join(", ") || "no action"}`];
    for (const c of r.copies) {
      const o = c.observed;
      lines.push(
        o.error
          ? `- Copy icon of ${c.title}: not checked: ${o.error}`
          : `- Copy icon of ${c.title}: ${o.copied ? `copied ${JSON.stringify(o.copied.text)} through ${o.copied.via}` : "copied nothing"}, ` +
              `tooltips ${quoted(o.tooltip, o.copiedTooltip, o.laterTooltip)}, the action ${o.result}, ${verdict(copyProblems(c.command, o))}`,
      );
    }
    for (const t of r.tooltips) {
      const o = t.observed;
      lines.push(o.error ? `- Icon of ${t.title}: not checked: ${o.error}` : `- Icon of ${t.title}: tooltip ${quoted(o.tooltip)}, ${verdict(tooltipProblems(t.expected, o))}`);
    }
    for (const u of r.runs) {
      const o = u.observed;
      lines.push(
        o.error
          ? `- Run icon of ${u.title}: not checked: ${o.error}`
          : `- Run icon of ${u.title}: ${o.result}, tooltips ${quoted(o.tooltip, o.executedTooltip, o.restoredTooltip)} once the page loaded again, ${verdict(runProblems(o))}`,
      );
    }
    for (const u of r.sections) {
      const o = u.observed;
      lines.push(
        o.error
          ? `- Chevron of ${u.title}: not checked: ${o.error}`
          : `- Chevron of ${u.title}: the section ${o.contentShown ? "shown" : "not shown"}, tooltips ${quoted(o.tooltip, o.shownTooltip)}, ` +
              `aria-expanded ${o.expanded ?? "none"}, ${o.shownExpanded ?? "none"}, ${verdict(sectionProblems(o))}`,
      );
    }
    return lines;
  });
}

// differs says what an icon showed, when it is not what was expected, as
// 'showed the tooltip "Copy" after the copy, not "Copied"'.
function differs(observed, expected, what, when) {
  if (observed === expected) return [];
  const shown = observed === null || observed === undefined ? what.replace(/^(\w+) (the )?/, "$1 no ") : `${what} ${JSON.stringify(observed)}`;
  return [`${shown}${when ? ` ${when}` : ""}, not ${JSON.stringify(expected)}`];
}

// checkActionIcons checks the icons of the actions on each page the checks
// name, in the instructions of the dashboard page shows, as a workshop user
// would with the pointer. Each page is loaded afresh, with the state the
// instructions keep for the browser tab cleared, so that no action shows a
// result, and then once more for the results a run left to be restored.
//
// What a copy puts on the clipboard is read as the instructions write it,
// since the clipboard itself can't be read over plain HTTP: an observer in
// their frame notes each text they hand navigator.clipboard.writeText, and
// whether the browser took it, and each copy event, with the text it copies.
export async function checkActionIcons(page, checks, log) {
  const results = [];
  for (const check of checks) {
    const result = { page: check.page, copyIcons: { expected: check.copy.map((c) => c.title), observed: [] }, copies: [], tooltips: [], runs: [], sections: [] };
    try {
      let frame = await loadPage(page, check.page, { fresh: true });
      await installCopyObserver(frame);
      result.copyIcons.observed = await frame.$$eval(".clickable-action", (els) =>
        els.filter((el) => el.querySelector(".clickable-action__header > .clickable-action__copy")).map((el) => el.querySelector(".clickable-action__title").textContent.trim()),
      );
      for (const t of check.tooltips) result.tooltips.push({ title: t.title, expected: t.tooltip, observed: await observe(frame, t.title, hoverIcon) });
      for (const c of check.copy) result.copies.push({ title: c.title, command: c.command, observed: await observe(frame, c.title, (a) => copyWithIcon(frame, a)) });
      for (const title of check.sections) result.sections.push({ title, observed: await observe(frame, title, showSection) });
      for (const title of check.run) result.runs.push({ title, observed: await observe(frame, title, runWithIcon) });
      if (result.runs.length) {
        frame = await loadPage(page, check.page, { fresh: false });
        for (const r of result.runs) {
          if (r.observed.error) continue;
          const restored = await observe(frame, r.title, hoverIcon);
          r.observed.restoredTooltip = restored.tooltip ?? null;
        }
      }
    } catch (e) {
      result.error = String(e.message || e).slice(0, 300);
    }
    log("action-icons", result);
    results.push(result);
  }
  return results;
}

// loadPage loads the instruction page slug into the dashboard's
// instructions, clearing first, when fresh, the state the instructions keep
// in the browser tab's session storage, and returns its frame once its
// scripts have run.
async function loadPage(page, slug, { fresh }) {
  const { frame } = await settledInstructionsFrame(page);
  if (!frame) throw new Error("the dashboard shows no instructions");
  await frame.evaluate((clear) => {
    if (clear) sessionStorage.clear();
    window.sessionAcceptanceLeaving = true;
  }, fresh);
  await page.evaluate((s) => {
    document.querySelector("#workshop-iframe").src = `/workshop/content/${s}/`;
  }, slug);
  for (let i = 0; i < 60; i++) {
    await sleep(1000);
    const { frame: loaded, slug: shown } = await settledInstructionsFrame(page);
    if (!loaded || shown !== slug) continue;
    const ready = await loaded.evaluate(() => !window.sessionAcceptanceLeaving && document.readyState === "complete").catch(() => false);
    if (ready) return loaded;
  }
  throw new Error(`the instructions did not load ${slug}`);
}

// observe finds the action of a title on the page and observes it with
// look, reporting an action it can't find or look at as an error.
async function observe(frame, title, look) {
  try {
    const action = await actionTitled(frame, title);
    if (!action) return { error: `no action titled ${title}` };
    return await look(action);
  } catch (e) {
    return { error: String(e.message || e).slice(0, 200) };
  }
}

async function actionTitled(frame, title) {
  for (const action of await frame.$$(".clickable-action")) {
    const shown = await action.evaluate((el) => (el.querySelector(".clickable-action__title") || el).textContent.trim());
    if (shown === title) return action;
  }
  return null;
}

const RUN_ICON = ".clickable-action__header > .clickable-action__run";
const COPY_ICON = ".clickable-action__header > .clickable-action__copy";

// hoverIcon reads the label of an action's icon, and the tooltip it shows
// when the pointer rests on it.
async function hoverIcon(action) {
  const button = await action.$(RUN_ICON);
  if (!button) return { button: false, label: null, tooltip: null };
  const tooltip = await hoverTooltip(button);
  const label = await attribute(button, "aria-label");
  await leave(action);
  return { button: true, label, tooltip };
}

// copyWithIcon clicks an action's copy icon, and reads what it put on the
// clipboard, the tooltips it showed before, just after and a moment after
// the copy, whether it showed a check, and the result the action shows.
async function copyWithIcon(frame, action) {
  const button = await action.$(COPY_ICON);
  if (!button) return { error: "the action has no copy icon" };
  const tooltip = await hoverTooltip(button);
  const label = await attribute(button, "aria-label");
  await frame.evaluate(() => {
    window.sessionAcceptanceCopies.length = 0;
  });
  await button.click();
  const copiedTooltip = await waitForTooltip(button, (t) => t === TOOLTIPS.copied, 2000);
  const check = await button.evaluate((b) => !!b.querySelector(".fa-check"));
  const copied = await settledCopy(frame);
  const result = await action.evaluate((el) => el.dataset.actionResult || "not run");
  const laterTooltip = await waitForTooltip(button, (t) => t !== null && t !== TOOLTIPS.copied, 5000);
  await leave(action);
  return { button: true, label, tooltip, copied, copiedTooltip, check, result, laterTooltip };
}

// showSection clicks the chevron of a hidden section, and reads its tooltip
// and aria-expanded before and after, and whether the section showed.
async function showSection(action) {
  const button = await action.$(RUN_ICON);
  if (!button) return { error: "the section's chevron is not a button" };
  const tooltip = await hoverTooltip(button);
  const expanded = await attribute(button, "aria-expanded");
  await button.click();
  const shownTooltip = await waitForTooltip(button, (t) => t === TOOLTIPS.hideSection, 3000);
  const shownLabel = await attribute(button, "aria-label");
  const shownExpanded = await attribute(button, "aria-expanded");
  const contentShown = await action.evaluate((el) => {
    // Each action's own script follows it, before the section's content.
    let next = el.nextElementSibling;
    while (next && next.tagName === "SCRIPT") next = next.nextElementSibling;
    return !!next && getComputedStyle(next).display !== "none";
  });
  await leave(action);
  return { button: true, tooltip, expanded, contentShown, shownTooltip, shownLabel, shownExpanded };
}

// runWithIcon clicks an action's icon, waits for the action's result, and
// reads the tooltip its icon showed before and after the run.
async function runWithIcon(action) {
  const button = await action.$(RUN_ICON);
  if (!button) return { error: "the action's icon is not a button" };
  const tooltip = await hoverTooltip(button);
  await button.click();
  let result = "not run";
  for (let i = 0; i < 60; i++) {
    result = await action.evaluate((el) => el.dataset.actionResult || "not run");
    if (result === "success" || result === "failure") break;
    await sleep(500);
  }
  const executedTooltip = await waitForTooltip(button, (t) => t === TOOLTIPS.executed, 3000);
  const label = await attribute(button, "aria-label");
  await leave(action);
  return { button: true, tooltip, result, executedTooltip, label, restoredTooltip: null };
}

function attribute(handle, name) {
  return handle.evaluate((el, n) => el.getAttribute(n), name);
}

// hoverTooltip rests the pointer on a button and returns the tooltip it
// shows, which Bootstrap shows half a second after the pointer enters.
async function hoverTooltip(button) {
  await button.hover();
  return waitForTooltip(button, (t) => t !== null, 3000);
}

// waitForTooltip returns the text of the tooltip a button shows once done
// says it is the one awaited, or whatever it shows once timeoutMs passes,
// null for none.
async function waitForTooltip(button, done, timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const shown = await button.evaluate((b) => {
      const id = b.getAttribute("aria-describedby");
      const tip = id ? document.getElementById(id) : null;
      return tip && tip.classList.contains("show") ? (tip.querySelector(".tooltip-inner")?.textContent ?? null) : null;
    });
    if (done(shown) || Date.now() > deadline) return shown;
    await sleep(100);
  }
}

// leave moves the pointer off an action's icons, onto its title, and waits
// for their tooltips to go.
async function leave(action) {
  const title = await action.$(".clickable-action__title");
  if (title) await title.hover();
  await sleep(400);
}

// installCopyObserver notes, in the instructions' frame, each text handed to
// navigator.clipboard.writeText and whether the browser took it, and each
// copy event with what it copies: the data a listener set, or else the
// selection, as when the instructions fall back to document.execCommand.
function installCopyObserver(frame) {
  return frame.evaluate(() => {
    const copies = [];
    window.sessionAcceptanceCopies = copies;
    const clipboard = navigator.clipboard;
    if (clipboard && typeof clipboard.writeText === "function") {
      const writeText = clipboard.writeText.bind(clipboard);
      clipboard.writeText = (text) => {
        const record = { via: "writeText", text: String(text), written: null };
        copies.push(record);
        return writeText(text).then(
          (value) => {
            record.written = true;
            return value;
          },
          (error) => {
            record.written = false;
            record.error = String(error);
            throw error;
          },
        );
      };
    }
    document.addEventListener(
      "copy",
      (e) => {
        const record = { via: "copy event", text: null, written: true };
        const el = document.activeElement;
        record.text = el && typeof el.selectionStart === "number" ? el.value.slice(el.selectionStart, el.selectionEnd) : String(document.getSelection() ?? "");
        const data = e.clipboardData;
        if (data) {
          const setData = data.setData.bind(data);
          data.setData = (type, value) => {
            if (/^text(\/plain)?$/i.test(type)) record.text = String(value);
            return setData(type, value);
          };
        }
        copies.push(record);
      },
      true,
    );
  });
}

// settledCopy waits for each write the observer noted to settle, and returns
// the last the browser took, or null for none.
async function settledCopy(frame) {
  for (let i = 0; i < 30; i++) {
    const copies = await frame.evaluate(() => window.sessionAcceptanceCopies.map(({ via, text, written }) => ({ via, text, written })));
    if (!copies.some((c) => c.written === null)) {
      const taken = copies.filter((c) => c.written).pop();
      return taken ? { via: taken.via, text: taken.text } : null;
    }
    await sleep(100);
  }
  return null;
}
