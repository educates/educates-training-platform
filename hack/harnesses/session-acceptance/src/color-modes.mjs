// The light and dark modes the run's website theme declares, and the check
// that the workshop dashboard offers them from its menu, that choosing one
// switches the dashboard, the instructions and the terminals, that System
// follows the system's preference, and that the choice carries over to the
// next session in the same browser.

import { loadInstructionPage, openDashboard, settledInstructionsFrame } from "./browser.mjs";
import {
  EDUCATES_DARK_PAGE,
  choose,
  chosenProblems,
  colorProblems,
  cookieProblems,
  menuProblems,
  preferSystem,
  readColors,
  readCookie,
  readFirstMode,
  readMenu,
  readTooltip,
  recordFirstMode,
} from "./color-mode-probes.mjs";
import { EXPECTED_TERMINAL, TERMINAL_KEYS, readTerminals, terminalBackground, terminalProblems, xtermTheme } from "./terminal-theme.mjs";
import { sleep } from "./timing.mjs";

// The CSS the theme adds to its style sheets for the dashboard, for the
// instructions and for the training portal: all three declare light and dark
// modes, and the dashboard's and the instructions' give dark values for some
// of the tokens they set on :root, leaving the others to keep their value in
// dark mode.
export function colorModeStyles() {
  const terminal = Object.entries(DARK_TERMINAL_TOKENS).map(([name, value]) => `  ${name}: ${value};`);
  return {
    dashboard: `:root { --educates-color-modes: light dark; }\n[data-bs-theme="dark"] {\n${terminal.join("\n")}\n}\n`,
    instructions: `:root { --educates-color-modes: light dark; }\n[data-bs-theme="dark"] { --educates-page-background: ${THEME_DARK_PAGE}; }\n`,
    portal: `:root { --educates-color-modes: light dark; }\n`,
  };
}

// The background the website theme gives the instructions' page in dark
// mode, the CSS named colour darkolivegreen.
const THEME_DARK_PAGE = "#556b2f";
const THEME_DARK_PAGE_SEEN = "rgb(85, 107, 47)";

// The elements of the dashboard and of the instructions in its frame read in
// dark mode, each with the page holding it, its name, its selector, whether
// its text colour is read as well as its background, and the background it
// has to have exactly, beyond being dark, with what gives it.
const SESSION_DARK_ELEMENTS = [
  { page: "dashboard", element: "page", selector: "body", text: true, exact: EDUCATES_DARK_PAGE },
  { page: "dashboard", element: "dialog", selector: "#terminate-session-dialog .modal-content", text: true },
  { page: "dashboard", element: "colour mode menu", selector: "#color-mode-menu .dropdown-menu" },
  {
    page: "instructions",
    element: "page",
    selector: ".page-content",
    text: true,
    exact: { background: THEME_DARK_PAGE_SEEN, what: `the website theme's dark --educates-page-background, ${THEME_DARK_PAGE_SEEN}` },
  },
  { page: "instructions", element: "clickable action's header", selector: ".clickable-action__header", text: true },
  { page: "instructions", element: "clickable action's body", selector: ".clickable-action__body", text: true },
];

// The terminal tokens the website theme gives in dark mode, and the
// xterm.js theme they give each terminal then: the website theme's dark
// values, its light values of the tokens it sets on :root alone, and
// Educates' dark values for every other key. The font size the theme sets
// on :root alone holds in dark mode too.
export const DARK_TERMINAL_TOKENS = {
  "--educates-terminal-background": "#002b36",
  "--educates-terminal-foreground": "#93a1a1",
  "--educates-terminal-cursor": "#cb4b16",
  "--educates-terminal-selection-background": "#073642",
};

const THEME_DARK_TERMINAL = { ...EXPECTED_TERMINAL.theme, ...xtermTheme(DARK_TERMINAL_TOKENS) };

const DARK_TERMINAL_BACKGROUND = terminalBackground(DARK_TERMINAL_TOKENS);

// colorModeProblems lists what a check found of the dashboard not offering
// or not following the modes, a problem each.
export function colorModeProblems(check) {
  const problems = [];
  if (!check.start.menu.shown) {
    problems.push("the dashboard shows no colour mode menu for a website theme declaring light dark");
  } else {
    problems.push(...menuProblems(check.start.menu, "system", "at the start", "between the refresh and full screen buttons"));
    problems.push(...modeProblems(check.start, "light", "at the start, in System with the system preferring light"));
  }
  if (check.dark) problems.push(...darkProblems(check));
  if (check.next) problems.push(...nextSessionProblems(check.next));
  if (check.system) problems.push(...systemProblems(check.system));
  if (check.light) problems.push(...lightProblems(check.light));
  if (check.error) problems.push(`could not be checked to the end: ${check.error}`);
  return problems.map((p) => `colour modes: ${p}`);
}

// darkProblems says what, once Dark was chosen, was not dark, and how the
// cookie storing the choice was not as the protocol needs.
function darkProblems(check) {
  const dark = check.dark;
  const when = "once Dark was chosen";
  const problems = [...chosenProblems(dark.menu, "dark"), ...modeProblems(dark, "dark", when), ...cookieProblems(check)];
  if (dark.tooltipOverMenu) problems.push(`the menu's button shows its tooltip ${JSON.stringify(dark.tooltipOverMenu)} over the open menu`);
  for (const c of dark.colors) problems.push(...colorProblems(c, SESSION_DARK_ELEMENTS));
  if (dark.accent !== check.start.accent) {
    problems.push(`the accent the website theme sets on :root alone is ${dark.accent} in dark mode, not its light value, ${check.start.accent}`);
  }
  problems.push(...darkTerminalProblems(dark.terminals, when));
  return problems;
}

// The pages of the next session, each opened afresh, with its name, the
// verbs it takes, and whether it is a page of terminals.
const NEXT_SESSION_PAGES = [
  { key: "dashboard", name: "the next session's dashboard", is: "is", has: "its" },
  { key: "instructions", name: "the next session's instructions in the dashboard", is: "are", has: "their" },
  { key: "instructionsWindow", name: "the next session's instructions in a window of their own", is: "are", has: "their" },
  { key: "terminalWindow", name: "the next session's terminal page in a window of its own", is: "is", has: "its", terminals: true },
];

// nextSessionProblems says which page of the next session, opened in the
// same browser, did not show the choice of Dark made in the session before,
// or set its mode only once its body had begun, too late for its first
// paint.
function nextSessionProblems(next) {
  if (next.error) return [`the next session could not be checked: ${next.error}`];
  const problems = [];
  for (const p of NEXT_SESSION_PAGES) {
    const seen = next[p.key];
    if (seen.mode !== "dark") problems.push(`${p.name} ${p.is} ${seen.mode ?? "in no mode"}, not dark, the choice made in the session before`);
    else if (!seen.beforeBody) problems.push(`${p.name} set ${p.has} mode only once ${p.has} body had begun, not before ${p.has} first paint`);
    if (p.key === "dashboard" && seen.checked !== "dark") problems.push(`the next session's menu checks ${seen.checked ?? "nothing"}, not dark`);
    if (p.terminals) problems.push(...darkTerminalProblems(seen.terminals, `on ${p.name}`, p.name));
  }
  return problems;
}

// systemProblems says what, once System was chosen, did not follow the
// system as it came to prefer dark, and then light again.
function systemProblems(system) {
  const toDark = "in System once the system came to prefer dark";
  const toLight = "in System once the system came back to prefer light";
  return [
    ...chosenProblems(system.menu, "system"),
    ...modeProblems(system.dark, "dark", toDark),
    ...darkTerminalProblems(system.dark.terminals, toDark),
    ...modeProblems(system.light, "light", toLight),
    ...lightTerminalProblems(system.light.terminals, toLight),
  ];
}

// lightProblems says what, once Light was chosen, was not light.
function lightProblems(light) {
  const when = "once Light was chosen";
  return [...chosenProblems(light.menu, "light"), ...modeProblems(light, "light", when), ...lightTerminalProblems(light.terminals, when)];
}

// darkTerminalProblems says how each terminal of a page, in dark mode, lacks
// the xterm.js theme the website theme's tokens and Educates' dark values
// give.
function darkTerminalProblems(terminals, when, page = "the dashboard") {
  if (!terminals.length) return [`${page} had no terminal to check ${when}`];
  const problems = [];
  for (const t of terminals) {
    const name = `terminal ${t.id} ${when}`;
    const theme = t.theme ?? {};
    for (const key of TERMINAL_KEYS) {
      const wanted = THEME_DARK_TERMINAL[key];
      if (wanted === undefined) {
        if (!theme[key]) problems.push(`${name} has no ${key}, which Educates' dark values give`);
      } else if (theme[key] !== wanted) {
        const light = EXPECTED_TERMINAL.theme[key] === wanted;
        problems.push(`${name} has the ${key} ${theme[key] ?? "of xterm.js"}, not ${light ? `${wanted}, which the website theme sets on :root alone` : `the website theme's dark ${wanted}`}`);
      }
    }
    if (t.fontSize !== EXPECTED_TERMINAL.fontSize) problems.push(`${name} has the font size ${t.fontSize}, not the website theme's ${EXPECTED_TERMINAL.fontSize}`);
    if (t.background !== null && t.background !== DARK_TERMINAL_BACKGROUND) {
      problems.push(`${name} draws its background ${t.background}, not the website theme's dark ${DARK_TERMINAL_BACKGROUND}`);
    }
  }
  return problems;
}

// lightTerminalProblems says how each terminal, in light mode, lacks the
// xterm.js theme the website theme's light tokens give.
function lightTerminalProblems(terminals, when) {
  if (!terminals.length) return [`the dashboard had no terminal to check ${when}`];
  return terminalProblems(terminals, when);
}

// modeProblems says which of the dashboard and the instructions are not in
// mode, when.
function modeProblems(seen, mode, when) {
  const problems = [];
  for (const [page, verb] of [["dashboard", "is"], ["instructions", "are"]]) {
    const actual = seen[page]?.mode;
    if (actual !== mode) problems.push(`the ${page} ${verb} ${actual ? actual : "in no mode"}, not ${mode}, ${when}`);
  }
  return problems;
}

// readColorModeCheck reads a fixture's colorModes, the slug of the
// instruction page whose elements are read in dark mode, which has
// clickable actions.
export function readColorModeCheck(value) {
  if (value === undefined) return null;
  if (typeof value !== "string" || !value) throw new Error(`colorModes must be the slug of an instruction page with clickable actions, not ${JSON.stringify(value)}`);
  return value;
}

// readDashboardMenu reads the dashboard's colour mode menu as readMenu does,
// with whether it is placed between the refresh and full screen buttons of
// the bar.
async function readDashboardMenu(page) {
  const menu = await readMenu(page);
  if (!menu.shown) return menu;
  const placed = await page.evaluate(() => {
    const bar = [...document.querySelectorAll("#workarea-controls button[id]")].map((b) => b.id);
    const at = bar.indexOf("color-mode-button");
    return bar[at - 1] === "refresh-button" && bar[at + 1] === "fullscreen-button";
  });
  return { ...menu, placed };
}

// readModes reads the mode of the dashboard and of the instructions in its
// frame, and the accent colour of the dashboard's dialog button.
function readModes(page) {
  return page.evaluate(() => {
    let frame = null;
    try {
      frame = document.getElementById("workshop-iframe")?.contentDocument ?? null;
    } catch {}
    const mode = (doc) => doc?.documentElement?.getAttribute("data-bs-theme") ?? null;
    const button = document.querySelector("#terminate-session-dialog-confirm");
    return {
      dashboard: { mode: mode(document) },
      instructions: { mode: mode(frame) },
      accent: button ? getComputedStyle(button).backgroundColor : null,
    };
  });
}

// recordingPage opens a page which records the first mode of each document
// it loads, as recordFirstMode does.
async function recordingPage(newPage) {
  const page = await newPage();
  await recordFirstMode(page);
  return page;
}

// checkNextSession requests another session of the environment, as the
// portal's robot client does for the fixture's own, opens its dashboard in
// the same browser context, whose cookies hold the choice, and opens its
// instructions and its first terminal each in a page of its own, as the
// dashboard's menu of actions does. It reads the mode of each, and ends the
// session.
async function checkNextSession({ portal, environment, newPage, cluster, portalUrl, log }) {
  let request;
  for (let attempt = 1; ; attempt++) {
    request = await portal.requestSession(environment);
    if (request.status === 200 || request.status < 500 || attempt === 3) break;
    await sleep(10_000);
  }
  if (request.status !== 200) return { error: `the session request answered HTTP ${request.status}: ${request.body.slice(0, 120)}` };
  const details = request.details;
  log("color-modes-next-session", { name: details.name });
  const opened = [];
  try {
    const host = `${cluster.protocol}://${cluster.hostname(details.name)}`;
    const dashboard = await recordingPage(newPage);
    opened.push(dashboard);
    await openDashboard(dashboard, portalUrl, details, cluster, log);
    await dashboard.waitForSelector('#color-mode-menu [aria-checked="true"]', { timeout: 60_000 });
    const checked = await dashboard.$eval('#color-mode-menu [aria-checked="true"]', (item) => item.dataset.colorMode);
    const { frame } = await settledInstructionsFrame(dashboard);
    const instructions = frame ? await readFirstMode(frame) : { mode: null, beforeBody: null };

    const instructionsWindow = await recordingPage(newPage);
    opened.push(instructionsWindow);
    await instructionsWindow.goto(`${host}/workshop/`, { waitUntil: "load", timeout: 120_000 });

    const terminalWindow = await recordingPage(newPage);
    opened.push(terminalWindow);
    await terminalWindow.goto(`${host}/terminal/session/1`, { waitUntil: "load", timeout: 120_000 });
    await terminalWindow.waitForFunction(() => !!window.educates?.terminals?.sessions?.["1"]?.terminal?.element, { timeout: 60_000 });
    await sleep(1000);

    return {
      session: details.name,
      dashboard: { ...(await readFirstMode(dashboard)), checked },
      instructions,
      instructionsWindow: await readFirstMode(instructionsWindow),
      terminalWindow: { ...(await readFirstMode(terminalWindow)), terminals: await readTerminals(terminalWindow) },
    };
  } catch (e) {
    return { session: details.name, error: String(e.message || e).slice(0, 200) };
  } finally {
    for (const p of opened) await p.close().catch(() => {});
    const t = await portal.terminate(details.name).catch((e) => ({ status: -1, body: String(e) }));
    log("color-modes-next-session-terminated", { status: t.status });
  }
}

// checkColorModes drives the dashboard the walk left, in a page whose
// system prefers light, through the menu: it reads the menu as the session
// starts, in System, chooses Dark and reads the dashboard, the instructions
// on the page slug, the terminals and the cookie, checks the choice carries
// over to the next session, chooses System and has the system prefer dark
// and then light, chooses Light, and leaves System chosen. It returns what
// it read, and why it stopped if it stopped early.
export async function checkColorModes({ page, slug, portal, environment, newPage, cluster, portalUrl, log }) {
  const check = { domain: cluster.domain, protocol: cluster.protocol };
  try {
    await loadInstructionPage(page, slug, { fresh: false });
    await sleep(1000);
    check.start = { menu: await readDashboardMenu(page), ...(await readModes(page)) };
    if (!check.start.menu.shown) return check;
    check.start.menu.tooltip = await readTooltip(page);

    const tooltipOverMenu = await choose(page, "dark");
    check.dark = {
      menu: await readDashboardMenu(page),
      tooltipOverMenu,
      ...(await readModes(page)),
      cookie: await readCookie(page),
      colors: await readColors(page, SESSION_DARK_ELEMENTS),
      terminals: await readTerminals(page),
    };

    check.next = await checkNextSession({ portal, environment, newPage, cluster, portalUrl, log });

    await choose(page, "system");
    check.system = { menu: await readDashboardMenu(page) };
    await preferSystem(page, "dark");
    check.system.dark = { ...(await readModes(page)), terminals: await readTerminals(page) };
    await preferSystem(page, "light");
    check.system.light = { ...(await readModes(page)), terminals: await readTerminals(page) };

    await choose(page, "light");
    check.light = { menu: await readDashboardMenu(page), ...(await readModes(page)), terminals: await readTerminals(page) };

    await choose(page, "system");
  } catch (e) {
    check.error = String(e.message || e).slice(0, 200);
  } finally {
    await preferSystem(page, "light").catch(() => {});
    log("color-modes", check);
  }
  return check;
}

// colorModesStep checks the colour modes of a fixture that names a page for
// them, on the walk's page, into the fixture's result.
export async function colorModesStep({ fixture, page, portal, environment, newPage, h, result, log, say }) {
  if (!fixture.colorModes) return;
  say("choosing each colour mode from the dashboard's menu, and opening another session in the same browser");
  result.colorModes = await checkColorModes({ page, slug: fixture.colorModes, portal, environment, newPage, cluster: h.cluster, portalUrl: h.portalUrl, log });
  result.problems.push(...colorModeProblems(result.colorModes));
}

// colorModeLines reports what the check found, in a line for the fixture's
// section of the report.
export function colorModeLines(check) {
  const problems = colorModeProblems(check).length;
  if (problems) return [`- Colour modes: ${problems} problem${problems === 1 ? "" : "s"}, among the fixture's problems`];
  const terminals = check.dark.terminals.map((t) => t.id).join(", ");
  return [
    `- Colour modes: the menu offered Light, Dark and System; Dark switched the dashboard, the instructions and terminals ${terminals}; ` +
      `System followed the system to dark and back; Light gave back the theme's light terminals`,
    `- Colour modes: the next session, ${check.next.session}, showed Dark from its first paint on its dashboard, its instructions and its terminal page`,
  ];
}
