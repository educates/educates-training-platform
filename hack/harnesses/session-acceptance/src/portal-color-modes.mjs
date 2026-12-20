// The check that the training portal offers the light, dark and system modes
// the run's website theme declares in its training-portal.css, from the
// workshop dashboard's menu in the portal's navbar, that choosing one
// switches the catalogue, and that the portal and the session's dashboard
// share the choice both ways, through the cookie on the ingress domain: a
// mode chosen in the portal holds in the dashboard, and one chosen in the
// dashboard holds back in the portal.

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
import { keyboardTooltipProblems } from "./bar-tooltips.mjs";
import { sleep } from "./timing.mjs";
import { keyboardTooltip } from "./tooltips.mjs";

// The elements of the catalogue read in dark mode, each with the page
// holding it, its name, its selector, whether its text colour is read as
// well as its background, and the background it has to have exactly, beyond
// being dark. The bar keeps the colour the website theme's rule on it gives
// in either mode, so it is not read.
const CATALOGUE_DARK_ELEMENTS = [
  { page: "catalogue", element: "page", selector: "body", text: true, exact: EDUCATES_DARK_PAGE },
  { page: "catalogue", element: "band behind the workshops", selector: ".jumbotron" },
  { page: "catalogue", element: "card of a workshop", selector: ".card", text: true },
  { page: "catalogue", element: "colour mode menu", selector: "#color-mode-menu .dropdown-menu" },
];

// portalColorModeProblems lists what a check found of the portal not offering
// or not following the modes, or not sharing the choice with the dashboard,
// a problem each.
export function portalColorModeProblems(check) {
  const problems = [];
  if (check.start) {
    if (!check.start.menu.shown) {
      problems.push("the catalogue's navbar shows no colour mode menu for a website theme declaring light dark in its training-portal.css");
    } else {
      problems.push(...menuProblems(check.start.menu, "system", "at the start", "at the right of the navbar, after the portal's title"));
      problems.push(...iconProblems(check.start.menu, "at the start"));
      if (check.start.keyboard) problems.push(...keyboardTooltipProblems("the menu's button", check.start.keyboard, check.start.menu.tooltip, { checkBelow: true }));
      if (check.start.mode !== "light") problems.push(`the catalogue is ${check.start.mode ?? "in no mode"}, not light, at the start, in System with the system preferring light`);
    }
  }
  if (check.dark) problems.push(...darkProblems(check));
  if (check.dashboardAfterPortalDark) {
    problems.push(...carriedProblems(check.dashboardAfterPortalDark, "dark", "the dashboard, loaded again once Dark was chosen in the portal,"));
  }
  if (check.catalogueAfterDashboardLight) {
    problems.push(...carriedProblems(check.catalogueAfterDashboardLight, "light", "the catalogue, loaded again once Light was chosen in the dashboard,"));
  }
  if (check.system) problems.push(...systemProblems(check.system));
  if (check.error) problems.push(`could not be checked to the end: ${check.error}`);
  return problems.map((p) => `portal colour modes: ${p}`);
}

// iconProblems says which of the menu's icons the portal doesn't draw, when.
function iconProblems(menu, when) {
  const missing = [...(menu.drawn ? [] : ["its button"]), ...menu.items.filter((i) => !i.iconDrawn).map((i) => `the item ${i.text}`)];
  return missing.length ? [`the menu draws no icon for ${missing.join(", ")} ${when}`] : [];
}

// darkProblems says what, once Dark was chosen in the portal, was not dark,
// and how the cookie storing the choice was not as the protocol needs.
function darkProblems(check) {
  const dark = check.dark;
  const when = "once Dark was chosen";
  const problems = [...chosenProblems(dark.menu, "dark"), ...cookieProblems(check)];
  if (dark.tooltipOverMenu) problems.push(`the menu's button shows its tooltip ${JSON.stringify(dark.tooltipOverMenu)} over the open menu`);
  if (dark.mode !== "dark") problems.push(`the catalogue is ${dark.mode ?? "in no mode"}, not dark, ${when}`);
  for (const c of dark.colors) problems.push(...colorProblems(c, CATALOGUE_DARK_ELEMENTS));
  return problems;
}

// carriedProblems says how a page loaded afresh did not show the mode chosen
// on the other side, from its first paint, with its menu checking it.
function carriedProblems(seen, mode, page) {
  if (seen.error) return [`${page} could not be checked: ${seen.error}`];
  const problems = [];
  if (seen.mode !== mode) problems.push(`${page} is ${seen.mode ?? "in no mode"}, not ${mode}`);
  else if (!seen.beforeBody) problems.push(`${page} set its mode only once its body had begun, not before its first paint`);
  if (seen.checked !== mode) problems.push(`${page} has its menu check ${seen.checked ?? "nothing"}, not ${mode}`);
  return problems;
}

// systemProblems says what, once System was chosen in the portal, did not
// follow the system as it came to prefer dark, and then light again.
function systemProblems(system) {
  const problems = [...chosenProblems(system.menu, "system")];
  if (system.dark !== "dark") problems.push(`the catalogue is ${system.dark ?? "in no mode"}, not dark, in System once the system came to prefer dark`);
  if (system.light !== "light") problems.push(`the catalogue is ${system.light ?? "in no mode"}, not light, in System once the system came back to prefer light`);
  return problems;
}

// readPortalMenu reads the portal's colour mode menu as readMenu does, with
// whether it is placed as the last thing at the right of the navbar, and
// whether the portal draws the icons of its button and of each item.
async function readPortalMenu(page) {
  const menu = await readMenu(page);
  if (!menu.shown) return menu;
  const drawn = await page.evaluate(() => {
    const draws = (el) => !!el && getComputedStyle(el, "::before").maskImage.startsWith("url(");
    const nav = document.querySelector("nav.navbar");
    const shown = [...(nav?.children ?? [])].filter((c) => c.offsetParent !== null);
    return {
      placed: shown.at(-1)?.id === "color-mode-menu" && shown.at(-2)?.textContent.trim() !== "",
      button: draws(document.querySelector("#color-mode-button .fa")),
      items: [...document.querySelectorAll("#color-mode-menu [data-color-mode] .color-mode-icon")].map(draws),
    };
  });
  return { ...menu, placed: drawn.placed, drawn: drawn.button, items: menu.items.map((item, i) => ({ ...item, iconDrawn: drawn.items[i] })) };
}

function readMode(page) {
  return page.evaluate(() => document.documentElement.getAttribute("data-bs-theme"));
}

// loadAfresh brings page to the front, loads it again, waits for its menu to
// check a choice, and returns its mode, whether it was set before the first
// paint, and what its menu checks. Headless Chrome doesn't draw a page behind
// another, and the pointer's moves and clicks wait for the page to be drawn.
async function loadAfresh(page) {
  const stop = await recordFirstMode(page);
  try {
    await page.bringToFront();
    await page.reload({ waitUntil: "load", timeout: 180_000 });
    await page.waitForSelector('#color-mode-menu [aria-checked="true"]', { timeout: 60_000 });
    await sleep(1000);
    const checked = await page.$eval('#color-mode-menu [aria-checked="true"]', (item) => item.dataset.colorMode);
    return { ...(await readFirstMode(page)), checked };
  } catch (e) {
    return { error: String(e.message || e).slice(0, 200) };
  } finally {
    await stop();
  }
}

// checkPortalColorModes opens the portal's catalogue in a page of the
// fixture's browser context, whose system prefers light and whose cookies
// hold the session's login and the choice of System the dashboard's own
// check left. It reads the portal's menu, and what keyboardTooltip reads of
// its button, chooses Dark from it and reads the catalogue and the cookie,
// loads the session's dashboard on the walk's page again, chooses Light from
// the dashboard's menu and loads the catalogue again, then chooses System in
// the portal and has the system prefer dark and then light. It leaves System
// chosen.
export async function checkPortalColorModes({ page, newPage, cluster, portalUrl, log }) {
  const check = { domain: cluster.domain, protocol: cluster.protocol };
  let portalPage = null;
  try {
    portalPage = await newPage();
    await portalPage.goto(`${portalUrl}/workshops/catalog/`, { waitUntil: "load", timeout: 120_000 });
    await sleep(1000);
    check.start = { menu: await readPortalMenu(portalPage), mode: await readMode(portalPage) };
    if (!check.start.menu.shown) return check;
    check.start.menu.tooltip = await readTooltip(portalPage);
    check.start.keyboard = await keyboardTooltip(portalPage, await portalPage.$("#color-mode-button"));

    const tooltipOverMenu = await choose(portalPage, "dark");
    check.dark = {
      menu: await readPortalMenu(portalPage),
      tooltipOverMenu,
      mode: await readMode(portalPage),
      cookie: await readCookie(portalPage),
      colors: await readColors(portalPage, CATALOGUE_DARK_ELEMENTS),
    };

    check.dashboardAfterPortalDark = await loadAfresh(page);
    if (!check.dashboardAfterPortalDark.error) await choose(page, "light");
    check.catalogueAfterDashboardLight = await loadAfresh(portalPage);

    await choose(portalPage, "system");
    check.system = { menu: await readPortalMenu(portalPage) };
    await preferSystem(portalPage, "dark");
    check.system.dark = await readMode(portalPage);
    await preferSystem(portalPage, "light");
    check.system.light = await readMode(portalPage);
  } catch (e) {
    check.error = String(e.message || e).slice(0, 200);
  } finally {
    if (portalPage) await preferSystem(portalPage, "light").catch(() => {});
    log("portal-color-modes", check);
    await portalPage?.close().catch(() => {});
    await page.bringToFront().catch(() => {});
  }
  return check;
}

// portalColorModesStep checks the portal's colour modes for a fixture that
// checks the dashboard's, after that check, on the walk's page, into the
// fixture's result.
export async function portalColorModesStep({ fixture, page, newPage, h, result, log, say }) {
  if (!fixture.colorModes) return;
  say("choosing colour modes from the portal's navbar, and carrying them to the dashboard and back");
  result.portalColorModes = await checkPortalColorModes({ page, newPage, cluster: h.cluster, portalUrl: h.portalUrl, log });
  result.problems.push(...portalColorModeProblems(result.portalColorModes));
}

// portalColorModeLines reports what the check found, in lines for the
// fixture's section of the report.
export function portalColorModeLines(check) {
  const problems = portalColorModeProblems(check).length;
  if (problems) return [`- Portal colour modes: ${problems} problem${problems === 1 ? "" : "s"}, among the fixture's problems`];
  return [
    "- Portal colour modes: the navbar's menu offered Light, Dark and System; Dark switched the catalogue; System followed the system to dark and back",
    "- Portal colour modes: Dark chosen in the portal held in the dashboard from its first paint, and Light chosen in the dashboard held back in the catalogue",
  ];
}
