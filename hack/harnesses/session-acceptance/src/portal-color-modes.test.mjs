import assert from "node:assert/strict";
import { test } from "node:test";
import { portalColorModeLines, portalColorModeProblems } from "./portal-color-modes.mjs";
import { themeFiles } from "./theme.mjs";

const ICONS = { light: "fa-sun", dark: "fa-moon", system: "fa-circle-half-stroke" };

// The menu as the portal's navbar shows it, with the check by choice.
function menu(choice) {
  return {
    shown: true,
    open: false,
    placed: true,
    tooltip: "Light or dark mode",
    label: "Light or dark mode",
    icon: ICONS[choice],
    drawn: true,
    items: ["light", "dark", "system"].map((mode) => ({
      text: mode[0].toUpperCase() + mode.slice(1),
      mode,
      checked: mode === choice,
      checkShown: mode === choice,
      iconDrawn: true,
    })),
  };
}

// A check finding everything as it should be, over http.
function asExpected() {
  return {
    domain: "dss10.10-10-10-1.nip.io",
    protocol: "http",
    start: { menu: menu("system"), mode: "light", keyboard: { focused: true, tooltip: "Light or dark mode", below: true, blurred: null, escaped: null } },
    dark: {
      menu: menu("dark"),
      tooltipOverMenu: null,
      mode: "dark",
      cookie: { value: "dark", domain: ".dss10.10-10-10-1.nip.io", sameSite: "Lax", secure: false },
      colors: [
        { page: "catalogue", element: "page", selector: "body", background: "rgb(13, 17, 23)", text: "rgb(230, 237, 243)" },
        { page: "catalogue", element: "band behind the workshops", selector: ".jumbotron", background: "rgb(22, 27, 34)" },
        { page: "catalogue", element: "card of a workshop", selector: ".card", background: "rgb(13, 17, 23)", text: "rgb(230, 237, 243)" },
        { page: "catalogue", element: "colour mode menu", selector: "#color-mode-menu .dropdown-menu", background: "rgb(13, 17, 23)" },
      ],
    },
    dashboardAfterPortalDark: { mode: "dark", beforeBody: true, checked: "dark" },
    catalogueAfterDashboardLight: { mode: "light", beforeBody: true, checked: "light" },
    system: { menu: menu("system"), dark: "dark", light: "light" },
  };
}

test("the run's website theme declares light and dark modes in the portal's style sheet", () => {
  assert.match(themeFiles("run-1")["training-portal.css"], /^:root \{ --educates-color-modes: light dark; \}$/m);
});

test("a portal offering the modes, switching the catalogue and sharing the choice with the dashboard both ways has no problem", () => {
  assert.deepEqual(portalColorModeProblems(asExpected()), []);
});

test("a navbar without the menu is a problem, and nothing more is checked", () => {
  const check = { domain: "d", protocol: "http", start: { menu: { shown: false }, mode: "light" } };

  assert.deepEqual(portalColorModeProblems(check), [
    "portal colour modes: the catalogue's navbar shows no colour mode menu for a website theme declaring light dark in its training-portal.css",
  ]);
});

test("a menu away from the right of the navbar, with other words, items or check than the dashboard's, or icons not drawn, is a problem each", () => {
  const check = asExpected();
  check.start.menu = {
    ...menu("light"),
    placed: false,
    tooltip: null,
    label: "Theme",
    drawn: false,
  };
  check.start.menu.items = check.start.menu.items.slice(0, 2).map((i) => ({ ...i, iconDrawn: i.mode !== "dark" }));

  assert.deepEqual(portalColorModeProblems(check), [
    "portal colour modes: the menu is not at the right of the navbar, after the portal's title",
    'portal colour modes: the menu\'s button shows the tooltip null, not "Light or dark mode"',
    'portal colour modes: the menu\'s button has the label "Theme", not "Light or dark mode"',
    'portal colour modes: the menu offers ["Light","Dark"], not ["Light","Dark","System"]',
    "portal colour modes: the menu checks light, not system, at the start",
    "portal colour modes: the menu's button shows fa-sun, not fa-circle-half-stroke, at the start",
    "portal colour modes: the menu draws no icon for its button, the item Dark at the start",
  ]);
});

test("a menu's button whose tooltip doesn't open below it on keyboard focus, or stays after Escape, is a problem each", () => {
  const check = asExpected();
  check.start.keyboard = { focused: true, tooltip: "Light or dark mode", below: false, blurred: null, escaped: "Light or dark mode" };

  assert.deepEqual(portalColorModeProblems(check), [
    `portal colour modes: the menu's button opens its tooltip "Light or dark mode" on keyboard focus elsewhere than below it`,
    `portal colour modes: the menu's button keeps its tooltip "Light or dark mode" after Escape`,
  ]);
});

test("a catalogue staying light once Dark was chosen, with light elements, is a problem for each", () => {
  const check = asExpected();
  check.dark.mode = "light";
  check.dark.colors = [
    { page: "catalogue", element: "page", selector: "body", background: "rgb(255, 255, 255)", text: "rgb(33, 37, 41)" },
    { page: "catalogue", element: "band behind the workshops", selector: ".jumbotron", background: "rgb(248, 249, 250)" },
    { page: "catalogue", element: "card of a workshop", selector: ".card", missing: true },
    { page: "catalogue", element: "colour mode menu", selector: "#color-mode-menu .dropdown-menu", background: "rgb(13, 17, 23)" },
  ];

  assert.deepEqual(portalColorModeProblems(check), [
    "portal colour modes: the catalogue is light, not dark, once Dark was chosen",
    "portal colour modes: the catalogue's page has the background rgb(255, 255, 255) in dark mode, not a dark one",
    "portal colour modes: the catalogue's page has the text colour rgb(33, 37, 41) in dark mode, not a light one",
    "portal colour modes: the catalogue's page has the background rgb(255, 255, 255) in dark mode, not Educates' dark background, rgb(13, 17, 23), which the website theme leaves unset",
    "portal colour modes: the catalogue's band behind the workshops has the background rgb(248, 249, 250) in dark mode, not a dark one",
    "portal colour modes: the catalogue shows no card of a workshop (.card) to read in dark mode",
  ]);
});

test("an element of the catalogue with no text colour in dark mode is a problem", () => {
  const check = asExpected();
  check.dark.colors[2].text = null;

  assert.deepEqual(portalColorModeProblems(check), ["portal colour modes: the catalogue's card of a workshop has no text colour in dark mode"]);
});

test("a page background dark but not Educates' own is a problem", () => {
  const check = asExpected();
  check.dark.colors[0].background = "rgb(33, 37, 41)";

  assert.deepEqual(portalColorModeProblems(check), [
    "portal colour modes: the catalogue's page has the background rgb(33, 37, 41) in dark mode, not Educates' dark background, rgb(13, 17, 23), which the website theme leaves unset",
  ]);
});

test("the tooltip over the open menu, the menu left open, and a cookie stored on the portal's host alone are problems", () => {
  const check = asExpected();
  check.dark.tooltipOverMenu = "Light or dark mode";
  check.dark.menu.open = true;
  check.dark.cookie = { value: "dark", domain: "portal-ui.dss10.10-10-10-1.nip.io", sameSite: "Lax", secure: false };

  assert.deepEqual(portalColorModeProblems(check), [
    "portal colour modes: the menu stays open once Dark was chosen",
    "portal colour modes: the choice is stored in a cookie on portal-ui.dss10.10-10-10-1.nip.io, not on the ingress domain dss10.10-10-10-1.nip.io",
    'portal colour modes: the menu\'s button shows its tooltip "Light or dark mode" over the open menu',
  ]);
});

test("a choice not carried from the portal to the dashboard, or back, is a problem, as is a mode set after the first paint", () => {
  const check = asExpected();
  check.dashboardAfterPortalDark = { mode: "light", beforeBody: true, checked: "system" };
  check.catalogueAfterDashboardLight = { mode: "light", beforeBody: false, checked: "light" };

  assert.deepEqual(portalColorModeProblems(check), [
    "portal colour modes: the dashboard, loaded again once Dark was chosen in the portal, is light, not dark",
    "portal colour modes: the dashboard, loaded again once Dark was chosen in the portal, has its menu check system, not dark",
    "portal colour modes: the catalogue, loaded again once Light was chosen in the dashboard, set its mode only once its body had begun, not before its first paint",
  ]);
});

test("a page that could not be loaded again is a problem naming why", () => {
  const check = asExpected();
  check.dashboardAfterPortalDark = { error: "timed out" };

  assert.deepEqual(portalColorModeProblems(check), ["portal colour modes: the dashboard, loaded again once Dark was chosen in the portal, could not be checked: timed out"]);
});

test("a catalogue not following the system under System is a problem", () => {
  const check = asExpected();
  check.system.dark = "light";
  check.system.light = "dark";

  assert.deepEqual(portalColorModeProblems(check), [
    "portal colour modes: the catalogue is light, not dark, in System once the system came to prefer dark",
    "portal colour modes: the catalogue is dark, not light, in System once the system came back to prefer light",
  ]);
});

test("a check that stopped early says why", () => {
  const check = asExpected();
  delete check.catalogueAfterDashboardLight;
  delete check.system;
  check.error = "Waiting for selector failed";

  assert.deepEqual(portalColorModeProblems(check), ["portal colour modes: could not be checked to the end: Waiting for selector failed"]);
});

test("the report says what the check saw, or how many problems it found", () => {
  assert.deepEqual(portalColorModeLines(asExpected()), [
    "- Portal colour modes: the navbar's menu offered Light, Dark and System; Dark switched the catalogue; System followed the system to dark and back",
    "- Portal colour modes: Dark chosen in the portal held in the dashboard from its first paint, and Light chosen in the dashboard held back in the catalogue",
  ]);

  const check = asExpected();
  check.system.dark = "light";
  assert.deepEqual(portalColorModeLines(check), ["- Portal colour modes: 1 problem, among the fixture's problems"]);
});
