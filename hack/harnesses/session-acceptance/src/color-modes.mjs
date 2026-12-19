// The light and dark modes the run's website theme declares, and the check
// that the workshop dashboard offers them from its menu, that choosing one
// switches the dashboard, the instructions and the terminals, that System
// follows the system's preference, and that the choice carries over to the
// next session in the same browser.

import { isDeepStrictEqual } from "node:util";
import { loadInstructionPage, openDashboard, settledInstructionsFrame } from "./browser.mjs";
import { EXPECTED_TERMINAL, readTerminals } from "./terminal-theme.mjs";
import { sleep } from "./timing.mjs";

// The CSS the theme adds to its style sheets for the dashboard and for the
// instructions: both declare light and dark modes, and give dark values for
// some of the tokens they set on :root, leaving the others to keep their
// value in dark mode.
export function colorModeStyles() {
  const terminal = Object.entries(DARK_TERMINAL_TOKENS).map(([name, value]) => `  ${name}: ${value};`);
  return {
    dashboard: `:root { --educates-color-modes: light dark; }\n[data-bs-theme="dark"] {\n${terminal.join("\n")}\n}\n`,
    instructions: `:root { --educates-color-modes: light dark; }\n[data-bs-theme="dark"] { --educates-page-background: ${THEME_DARK_PAGE}; }\n`,
  };
}

// The menu's tooltip and items, and the icon its button shows for each
// choice.
const TOOLTIP = "Light or dark mode";
const ITEMS = ["Light", "Dark", "System"];
const ICONS = { light: "fa-sun", dark: "fa-moon", system: "fa-circle-half-stroke" };

// The background Educates gives a page in dark mode, which the website theme
// leaves unset, and the background the website theme gives the
// instructions' page in dark mode, the CSS named colour darkolivegreen.
const EDUCATES_DARK_BACKGROUND = "rgb(13, 17, 23)";
const THEME_DARK_PAGE = "#556b2f";
const THEME_DARK_PAGE_SEEN = "rgb(85, 107, 47)";

// The colours each element read in dark mode has to have exactly, beyond
// being dark, with what gives them.
const EXACT_DARK_COLOURS = [
  { page: "dashboard", element: "page", background: EDUCATES_DARK_BACKGROUND, what: "Educates' dark background, rgb(13, 17, 23), which the website theme leaves unset" },
  { page: "instructions", element: "page", background: THEME_DARK_PAGE_SEEN, what: `the website theme's dark --educates-page-background, ${THEME_DARK_PAGE_SEEN}` },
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

const THEME_DARK_TERMINAL = {
  ...EXPECTED_TERMINAL.theme,
  background: "#002b36",
  foreground: "#93a1a1",
  cursor: "#cb4b16",
  selectionBackground: "#073642",
};

const DARK_TERMINAL_BACKGROUND = "rgb(0, 43, 54)";

// Every colour key of xterm.js's theme that a terminal token sets.
const TERMINAL_KEYS = [
  "background", "foreground", "cursor", "cursorAccent", "selectionBackground",
  "black", "red", "green", "yellow", "blue", "magenta", "cyan", "white",
  "brightBlack", "brightRed", "brightGreen", "brightYellow", "brightBlue", "brightMagenta", "brightCyan", "brightWhite",
];

// The relative luminance, from 0 for black to 1 for white, below which a
// background is dark, and above which a text colour is light.
const DARK_BACKGROUND = 0.2;
const LIGHT_TEXT = 0.4;

// colorModeProblems lists what a check found of the dashboard not offering
// or not following the modes, a problem each.
export function colorModeProblems(check) {
  const problems = [];
  if (!check.start.menu.shown) {
    problems.push("the dashboard shows no colour mode menu for a website theme declaring light dark");
  } else {
    problems.push(...menuProblems(check.start.menu, "system", "at the start"));
    problems.push(...modeProblems(check.start, "light", "at the start, in System with the system preferring light"));
  }
  if (check.dark) problems.push(...darkProblems(check));
  if (check.next) problems.push(...nextSessionProblems(check.next));
  if (check.system) problems.push(...systemProblems(check.system));
  if (check.light) problems.push(...lightProblems(check.light));
  if (check.error) problems.push(`could not be checked to the end: ${check.error}`);
  return problems.map((p) => `colour modes: ${p}`);
}

// menuProblems says how the menu differs from one showing choice, when.
function menuProblems(menu, choice, when) {
  const problems = [];
  if (menu.open) problems.push(`the menu is open ${when}, before anything was chosen`);
  if (!menu.between) problems.push("the menu is not between the refresh and full screen buttons");
  if (menu.tooltip !== TOOLTIP) problems.push(`the menu's button shows the tooltip ${JSON.stringify(menu.tooltip)}, not ${JSON.stringify(TOOLTIP)}`);
  if (menu.label !== TOOLTIP) problems.push(`the menu's button has the label ${JSON.stringify(menu.label)}, not ${JSON.stringify(TOOLTIP)}`);
  const texts = menu.items.map((i) => i.text);
  if (JSON.stringify(texts) !== JSON.stringify(ITEMS)) problems.push(`the menu offers ${JSON.stringify(texts)}, not ${JSON.stringify(ITEMS)}`);
  problems.push(...choiceProblems(menu, choice, when));
  return problems;
}

// choiceProblems says how the menu's checks and icon differ from those of
// choice, when.
function choiceProblems(menu, choice, when) {
  const problems = checkProblems(menu, choice, when);
  if (menu.icon !== ICONS[choice]) problems.push(`the menu's button shows ${menu.icon ?? "no icon"}, not ${ICONS[choice]}, ${when}`);
  return problems;
}

// chosenProblems says how the menu, once choice was chosen from it, differs
// from a closed menu showing that choice.
function chosenProblems(menu, choice) {
  const when = `once ${ITEMS.find((i) => i.toLowerCase() === choice)} was chosen`;
  return [...(menu.open ? [`the menu stays open ${when}`] : []), ...choiceProblems(menu, choice, when)];
}

// darkProblems says what, once Dark was chosen, was not dark, and how the
// cookie storing the choice was not as the protocol needs.
function darkProblems(check) {
  const dark = check.dark;
  const when = "once Dark was chosen";
  const problems = [...chosenProblems(dark.menu, "dark"), ...modeProblems(dark, "dark", when), ...cookieProblems(check)];
  if (dark.tooltipOverMenu) problems.push(`the menu's button shows its tooltip ${JSON.stringify(dark.tooltipOverMenu)} over the open menu`);
  for (const c of dark.colours) problems.push(...colourProblems(c));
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
  const problems = [];
  for (const t of terminals) {
    const name = `terminal ${t.id} ${when}`;
    if (!isDeepStrictEqual(t.theme, EXPECTED_TERMINAL.theme)) problems.push(`${name} has the xterm.js theme ${JSON.stringify(t.theme)}, not the website theme's light one`);
    if (t.fontSize !== EXPECTED_TERMINAL.fontSize) problems.push(`${name} has the font size ${t.fontSize}, not the website theme's ${EXPECTED_TERMINAL.fontSize}`);
    if (t.background !== null && t.background !== EXPECTED_TERMINAL.background) {
      problems.push(`${name} draws its background ${t.background}, not the website theme's ${EXPECTED_TERMINAL.background}`);
    }
  }
  return problems;
}

function cookieProblems({ dark: { cookie }, domain, protocol }) {
  if (!cookie) return ["the choice of Dark is stored in no cookie"];
  const problems = [];
  if (cookie.value !== "dark") problems.push(`the choice of Dark is stored as ${JSON.stringify(cookie.value)}`);
  if (cookie.domain.replace(/^\./, "") !== domain) problems.push(`the choice is stored in a cookie on ${cookie.domain}, not on the ingress domain ${domain}`);
  const wanted = protocol === "https" ? { sameSite: "None", secure: true, text: "SameSite=None and Secure" } : { sameSite: "Lax", secure: false, text: "SameSite=Lax" };
  if (cookie.sameSite !== wanted.sameSite || cookie.secure !== wanted.secure) {
    problems.push(`the choice's cookie is SameSite=${cookie.sameSite} and ${cookie.secure ? "Secure" : "not Secure"}, not ${wanted.text} as over ${protocol}`);
  }
  return problems;
}

// colourProblems says how an element read in dark mode is not dark: a light
// background, a dark text colour, or a colour other than the one it has to
// have.
function colourProblems(c) {
  if (c.missing) return [`the ${c.page} show${c.page === "instructions" ? "" : "s"} no ${c.element} (${c.selector}) to read in dark mode`];
  const name = `${possessive(c.page)} ${c.element}`;
  const problems = [];
  if (c.background === null || !(luminance(c.background) < DARK_BACKGROUND)) {
    problems.push(c.background === null ? `${name} has no background in dark mode` : `${name} has the background ${c.background} in dark mode, not a dark one`);
  }
  if (c.text !== undefined) {
    if (c.text === null) problems.push(`${name} has no text colour in dark mode`);
    else if (!(luminance(c.text) > LIGHT_TEXT)) problems.push(`${name} has the text colour ${c.text} in dark mode, not a light one`);
  }
  const exact = EXACT_DARK_COLOURS.find((e) => e.page === c.page && e.element === c.element);
  if (exact && c.background !== exact.background) problems.push(`${name} has the background ${c.background} in dark mode, not ${exact.what}`);
  return problems;
}

function possessive(page) {
  return page === "instructions" ? "the instructions'" : `the ${page}'s`;
}

// luminance returns the relative luminance of an opaque colour as
// getComputedStyle gives it, rgb() or rgba() with channels from 0 to 255, or
// color(srgb ...) with channels from 0 to 1, as for a color-mix() colour. It
// returns NaN for a transparent colour or another form.
export function luminance(colour) {
  const value = colour ?? "";
  let channels = null;
  let alpha;
  const rgb = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+)\s*)?\)$/.exec(value);
  if (rgb) {
    channels = [rgb[1], rgb[2], rgb[3]].map((v) => Number(v) / 255);
    alpha = rgb[4];
  }
  const srgb = /^color\(srgb\s+([\d.e-]+)\s+([\d.e-]+)\s+([\d.e-]+)\s*(?:\/\s*([\d.]+)\s*)?\)$/.exec(value);
  if (srgb) {
    channels = [srgb[1], srgb[2], srgb[3]].map(Number);
    alpha = srgb[4];
  }
  if (!channels || (alpha !== undefined && Number(alpha) === 0)) return NaN;
  const [r, g, b] = channels.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// checkProblems says how the items the menu checks, for screen readers and
// with the check it shows, differ from the choice alone.
function checkProblems(menu, choice, when) {
  const checked = names(menu.items.filter((i) => i.checked).map((i) => i.mode));
  const shown = names(menu.items.filter((i) => i.checkShown).map((i) => i.mode));
  const problems = [];
  if (checked !== choice) problems.push(`the menu checks ${checked}, not ${choice}, ${when}`);
  if (shown !== checked) problems.push(`the menu shows its check by ${shown}, but checks ${checked} for screen readers, ${when}`);
  return problems;
}

function names(modes) {
  return modes.length ? modes.join(" and ") : "nothing";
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

// The name of the cookie the dashboard stores the choice in.
const COOKIE = "educates-color-mode";

// The elements read in dark mode, each with the page holding it, its name,
// its selector, and whether its text colour is read as well as its
// background.
const DARK_ELEMENTS = [
  { page: "dashboard", element: "page", selector: "body", text: true },
  { page: "dashboard", element: "dialog", selector: "#terminate-session-dialog .modal-content", text: true },
  { page: "dashboard", element: "colour mode menu", selector: "#color-mode-menu .dropdown-menu" },
  { page: "instructions", element: "page", selector: ".page-content", text: true },
  { page: "instructions", element: "clickable action's header", selector: ".clickable-action__header", text: true },
  { page: "instructions", element: "clickable action's body", selector: ".clickable-action__body", text: true },
];

// readMenu reads the dashboard's colour mode menu: whether it shows and
// whether it is open, whether its button sits between the refresh and full
// screen buttons of the bar, the button's label and icon, and each item with
// whether it is checked, for screen readers and by the check it shows.
function readMenu(page) {
  return page.evaluate((icons) => {
    const menu = document.getElementById("color-mode-menu");
    const button = document.getElementById("color-mode-button");
    if (!menu || !button || button.offsetParent === null) return { shown: false };
    const bar = [...document.querySelectorAll("#workarea-controls button[id]")].map((b) => b.id);
    const at = bar.indexOf("color-mode-button");
    return {
      shown: true,
      open: button.getAttribute("aria-expanded") === "true" || !!menu.querySelector(".dropdown-menu.show"),
      between: bar[at - 1] === "refresh-button" && bar[at + 1] === "fullscreen-button",
      label: button.getAttribute("aria-label"),
      icon: [...(button.querySelector(".fa")?.classList ?? [])].find((c) => icons.includes(c)) ?? null,
      items: [...menu.querySelectorAll("[data-color-mode]")].map((item) => ({
        text: item.textContent.trim(),
        mode: item.dataset.colorMode,
        checked: item.getAttribute("aria-checked") === "true",
        checkShown: !!item.querySelector(".color-mode-check:not(.invisible)"),
      })),
    };
  }, Object.values(ICONS));
}

// readTooltip rests the pointer on the menu's button, and returns the text
// of the tooltip shown once Bootstrap's delay has passed and the tooltip of
// any button the pointer rested on before has faded, or null for none. It
// then moves the pointer onto the terminals, away from the bar.
async function readTooltip(page) {
  await page.hover("#color-mode-button");
  await sleep(1000);
  const tooltip = await page.evaluate(() => [...document.querySelectorAll(".tooltip.show .tooltip-inner")].map((t) => t.textContent).pop() ?? null);
  await page.mouse.move(1000, 600);
  await sleep(400);
  return tooltip;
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

// readColours reads the background, and the text colour where asked, of
// each element of DARK_ELEMENTS, in the dashboard or in the instructions in
// its frame.
function readColours(page) {
  return page.evaluate((elements) => {
    let frame = null;
    try {
      frame = document.getElementById("workshop-iframe")?.contentDocument ?? null;
    } catch {}
    return elements.map(({ page, element, selector, text }) => {
      const el = (page === "dashboard" ? document : frame)?.querySelector(selector);
      if (!el) return { page, element, selector, missing: true };
      const style = getComputedStyle(el);
      return { page, element, selector, background: style.backgroundColor, ...(text ? { text: style.color } : {}) };
    });
  }, DARK_ELEMENTS);
}

// choose opens the menu and chooses mode, as the workshop user does, and
// waits for the instructions and the terminals to follow. The pointer moves
// onto the menu's button first, and waits there for the tooltip of a button
// it rested on before, such as the full screen button's, which can show over
// the menu's button, to fade. With the menu open, the pointer rests on the
// button past the tooltip's delay, and choose returns the text of the
// tooltip then shown over the menu, or null for none.
async function choose(page, mode) {
  await page.hover("#color-mode-button");
  await sleep(400);
  await page.click("#color-mode-button");
  const item = `#color-mode-menu .dropdown-menu.show [data-color-mode="${mode}"]`;
  await page.waitForSelector(item, { visible: true, timeout: 5000 });
  await sleep(800);
  const tooltipOverMenu = await page.evaluate(() => [...document.querySelectorAll(".tooltip.show .tooltip-inner")].map((t) => t.textContent).pop() ?? null);
  await page.hover(item);
  await sleep(200);
  await page.click(item);
  await sleep(1000);
  return tooltipOverMenu;
}

// preferSystem has the system, as the page sees it, prefer scheme, and waits
// for the page to follow.
async function preferSystem(page, scheme) {
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: scheme }]);
  await sleep(1000);
}

async function readCookie(page) {
  const cookie = (await page.browserContext().cookies()).find((c) => c.name === COOKIE);
  return cookie ? { value: cookie.value, domain: cookie.domain, sameSite: cookie.sameSite ?? null, secure: cookie.secure } : null;
}

// recordingPage opens a page which records, in each document it loads, the
// first mode set on the document and whether its body had begun by then: a
// mode set before the body begins is set before the first paint.
async function recordingPage(newPage) {
  const page = await newPage();
  await page.evaluateOnNewDocument(() => {
    const record = { mode: null, beforeBody: null };
    window.sessionAcceptanceColorMode = record;
    new MutationObserver((records, observer) => {
      const mode = document.documentElement?.getAttribute("data-bs-theme");
      if (!mode) return;
      record.mode = mode;
      record.beforeBody = !document.body;
      observer.disconnect();
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["data-bs-theme"] });
  });
  return page;
}

function readRecord(target) {
  return target.evaluate(() => ({
    mode: document.documentElement.getAttribute("data-bs-theme"),
    beforeBody: window.sessionAcceptanceColorMode?.beforeBody ?? null,
  }));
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
    const instructions = frame ? await readRecord(frame) : { mode: null, beforeBody: null };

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
      dashboard: { ...(await readRecord(dashboard)), checked },
      instructions,
      instructionsWindow: await readRecord(instructionsWindow),
      terminalWindow: { ...(await readRecord(terminalWindow)), terminals: await readTerminals(terminalWindow) },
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
    check.start = { menu: await readMenu(page), ...(await readModes(page)) };
    if (!check.start.menu.shown) return check;
    check.start.menu.tooltip = await readTooltip(page);

    const tooltipOverMenu = await choose(page, "dark");
    check.dark = {
      menu: await readMenu(page),
      tooltipOverMenu,
      ...(await readModes(page)),
      cookie: await readCookie(page),
      colours: await readColours(page),
      terminals: await readTerminals(page),
    };

    check.next = await checkNextSession({ portal, environment, newPage, cluster, portalUrl, log });

    await choose(page, "system");
    check.system = { menu: await readMenu(page) };
    await preferSystem(page, "dark");
    check.system.dark = { ...(await readModes(page)), terminals: await readTerminals(page) };
    await preferSystem(page, "light");
    check.system.light = { ...(await readModes(page)), terminals: await readTerminals(page) };

    await choose(page, "light");
    check.light = { menu: await readMenu(page), ...(await readModes(page)), terminals: await readTerminals(page) };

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
