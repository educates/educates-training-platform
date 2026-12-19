import assert from "node:assert/strict";
import { test } from "node:test";
import { colorModeLines, colorModeProblems, colorModeStyles, luminance, readColorModeCheck } from "./color-modes.mjs";

// The menu as the dashboard shows it, with the check by choice and the
// button's icon icon.
function menu(choice, icon) {
  return {
    shown: true,
    open: false,
    between: true,
    tooltip: "Light or dark mode",
    label: "Light or dark mode",
    icon,
    items: ["light", "dark", "system"].map((mode) => ({
      text: mode[0].toUpperCase() + mode.slice(1),
      mode,
      checked: mode === choice,
      checkShown: mode === choice,
    })),
  };
}

const LIGHT_TERMINAL = {
  theme: {
    background: "#fdf6e3",
    foreground: "#073642",
    cursor: "#d33682",
    selectionBackground: "#eee8d5",
    red: "#dc322f",
    brightBlue: "#268bd2",
  },
  fontSize: 14,
  background: "rgb(253, 246, 227)",
};

// Educates' dark palette, for the keys the website theme leaves to it.
const EDUCATES_DARK = {
  cursorAccent: "#0d1117",
  black: "#484f58",
  green: "#3fb950",
  yellow: "#d29922",
  blue: "#58a6ff",
  magenta: "#bc8cff",
  cyan: "#39c5cf",
  white: "#b1bac4",
  brightBlack: "#7d8590",
  brightRed: "#ffa198",
  brightGreen: "#56d364",
  brightYellow: "#e3b341",
  brightMagenta: "#d2a8ff",
  brightCyan: "#56d4dd",
  brightWhite: "#ffffff",
};

const DARK_TERMINAL = {
  theme: {
    ...EDUCATES_DARK,
    background: "#002b36",
    foreground: "#93a1a1",
    cursor: "#cb4b16",
    selectionBackground: "#073642",
    red: "#dc322f",
    brightBlue: "#268bd2",
  },
  fontSize: 14,
  background: "rgb(0, 43, 54)",
};

const terminals = (drawn) => ["1", "2"].map((id) => ({ id, ...drawn }));

const modes = (dashboard, instructions = dashboard) => ({ dashboard: { mode: dashboard }, instructions: { mode: instructions } });

// What the check observes of a dashboard whose website theme declares light
// and dark modes, when everything is as it should be.
function asExpected() {
  return {
    domain: "dss05.educates.test",
    protocol: "https",
    start: { menu: menu("system", "fa-circle-half-stroke"), ...modes("light"), accent: "rgb(160, 82, 45)" },
    dark: {
      menu: menu("dark", "fa-moon"),
      tooltipOverMenu: null,
      ...modes("dark"),
      accent: "rgb(160, 82, 45)",
      cookie: { value: "dark", domain: ".dss05.educates.test", sameSite: "None", secure: true },
      colours: [
        { page: "dashboard", element: "page", background: "rgb(13, 17, 23)", text: "rgb(230, 237, 243)" },
        { page: "dashboard", element: "dialog", background: "rgb(13, 17, 23)", text: "rgb(230, 237, 243)" },
        { page: "instructions", element: "page", background: "rgb(85, 107, 47)", text: "rgb(230, 237, 243)" },
        { page: "instructions", element: "clickable action's header", background: "rgb(61, 90, 26)", text: "rgb(230, 237, 243)" },
      ],
      terminals: terminals(DARK_TERMINAL),
    },
    next: {
      session: "dss05-dashboard-styling-w01-s002",
      dashboard: { mode: "dark", beforeBody: true, checked: "dark" },
      instructions: { mode: "dark", beforeBody: true },
      instructionsWindow: { mode: "dark", beforeBody: true },
      terminalWindow: { mode: "dark", beforeBody: true, terminals: [{ id: "1", ...DARK_TERMINAL }] },
    },
    system: {
      menu: menu("system", "fa-circle-half-stroke"),
      dark: { ...modes("dark"), terminals: terminals(DARK_TERMINAL) },
      light: { ...modes("light"), terminals: terminals(LIGHT_TERMINAL) },
    },
    light: { menu: menu("light", "fa-sun"), ...modes("light"), terminals: terminals(LIGHT_TERMINAL) },
  };
}

test("a dashboard that offers the modes, switches to each and carries the choice to the next session is no problem", () => {
  assert.deepEqual(colorModeProblems(asExpected()), []);
});

test("a menu that doesn't show is the one problem of the start, since nothing else can be chosen", () => {
  const check = asExpected();
  check.start.menu = { shown: false };
  delete check.dark;
  delete check.next;
  delete check.system;
  delete check.light;

  assert.deepEqual(colorModeProblems(check), ["colour modes: the dashboard shows no colour mode menu for a website theme declaring light dark"]);
});

test("a menu out of place, with another tooltip, other items or another check, is a problem each", () => {
  const check = asExpected();
  check.start.menu.between = false;
  check.start.menu.tooltip = null;
  check.start.menu.label = "Theme";
  check.start.menu.items = check.start.menu.items.slice(0, 2);
  check.start.menu.items[0].checked = true;
  check.start.menu.items[0].checkShown = true;

  assert.deepEqual(colorModeProblems(check), [
    "colour modes: the menu is not between the refresh and full screen buttons",
    'colour modes: the menu\'s button shows the tooltip null, not "Light or dark mode"',
    'colour modes: the menu\'s button has the label "Theme", not "Light or dark mode"',
    'colour modes: the menu offers ["Light","Dark"], not ["Light","Dark","System"]',
    "colour modes: the menu checks light, not system, at the start",
  ]);
});

test("a start in another mode than the system's, the system preferring light, is a problem of each page", () => {
  const check = asExpected();
  check.start.menu.icon = "fa-moon";
  check.start.dashboard.mode = "dark";
  check.start.instructions.mode = null;

  assert.deepEqual(colorModeProblems(check), [
    "colour modes: the menu's button shows fa-moon, not fa-circle-half-stroke, at the start",
    "colour modes: the dashboard is dark, not light, at the start, in System with the system preferring light",
    "colour modes: the instructions are in no mode, not light, at the start, in System with the system preferring light",
  ]);
});

test("choosing Dark and finding a page, the menu or the cookie not following is a problem each", () => {
  const check = asExpected();
  check.dark.menu = menu("system", "fa-circle-half-stroke");
  check.dark.instructions.mode = "light";
  check.dark.cookie = { value: "dark", domain: "dss05-dashboard-styling-w01-s001.dss05.educates.test", sameSite: "Lax", secure: false };

  assert.deepEqual(colorModeProblems(check), [
    "colour modes: the menu checks system, not dark, once Dark was chosen",
    "colour modes: the menu's button shows fa-circle-half-stroke, not fa-moon, once Dark was chosen",
    "colour modes: the instructions are light, not dark, once Dark was chosen",
    "colour modes: the choice is stored in a cookie on dss05-dashboard-styling-w01-s001.dss05.educates.test, not on the ingress domain dss05.educates.test",
    "colour modes: the choice's cookie is SameSite=Lax and not Secure, not SameSite=None and Secure as over https",
  ]);
});

test("a choice stored nowhere, or as another value, is a problem", () => {
  const check = asExpected();
  check.dark.cookie = null;
  assert.deepEqual(colorModeProblems(check), ["colour modes: the choice of Dark is stored in no cookie"]);

  check.dark.cookie = { value: "light", domain: "dss05.educates.test", sameSite: "None", secure: true };
  assert.deepEqual(colorModeProblems(check), ['colour modes: the choice of Dark is stored as "light"']);
});

test("over http the choice's cookie is SameSite=Lax", () => {
  const check = asExpected();
  check.protocol = "http";
  check.dark.cookie = { value: "dark", domain: ".dss05.educates.test", sameSite: "Lax", secure: false };
  assert.deepEqual(colorModeProblems(check), []);

  check.dark.cookie.sameSite = "None";
  check.dark.cookie.secure = true;
  assert.deepEqual(colorModeProblems(check), ["colour modes: the choice's cookie is SameSite=None and Secure, not SameSite=Lax as over http"]);
});

test("in dark mode, an element light where the website theme sets no colour, or the theme's own dark value lost, is a problem", () => {
  const check = asExpected();
  check.dark.colours[0].background = "rgb(255, 255, 255)";
  check.dark.colours[0].text = "rgb(33, 37, 41)";
  check.dark.colours[2].background = "rgb(22, 27, 34)";
  check.dark.colours[3].background = "rgb(154, 205, 50)";
  check.dark.colours[3].text = null;
  check.dark.accent = "rgb(13, 110, 253)";

  assert.deepEqual(colorModeProblems(check), [
    "colour modes: the dashboard's page has the background rgb(255, 255, 255) in dark mode, not a dark one",
    "colour modes: the dashboard's page has the text colour rgb(33, 37, 41) in dark mode, not a light one",
    "colour modes: the dashboard's page has the background rgb(255, 255, 255) in dark mode, not Educates' dark background, rgb(13, 17, 23), which the website theme leaves unset",
    "colour modes: the instructions' page has the background rgb(22, 27, 34) in dark mode, not the website theme's dark --educates-page-background, rgb(85, 107, 47)",
    "colour modes: the instructions' clickable action's header has the background rgb(154, 205, 50) in dark mode, not a dark one",
    "colour modes: the instructions' clickable action's header has no text colour in dark mode",
    "colour modes: the accent the website theme sets on :root alone is rgb(13, 110, 253) in dark mode, not its light value, rgb(160, 82, 45)",
  ]);
});

test("a terminal in dark mode losing the website theme's dark values, its values set on :root alone, or Educates' for the rest is a problem", () => {
  const check = asExpected();
  const lost = structuredClone(DARK_TERMINAL);
  lost.theme.background = "#0d1117";
  lost.theme.red = "#ff7b72";
  delete lost.theme.green;
  lost.background = "rgb(13, 17, 23)";
  check.dark.terminals = [{ id: "1", ...DARK_TERMINAL }, { id: "2", ...lost }];

  assert.deepEqual(colorModeProblems(check), [
    "colour modes: terminal 2 once Dark was chosen has the background #0d1117, not the website theme's dark #002b36",
    "colour modes: terminal 2 once Dark was chosen has the red #ff7b72, not #dc322f, which the website theme sets on :root alone",
    "colour modes: terminal 2 once Dark was chosen has no green, which Educates' dark values give",
    "colour modes: terminal 2 once Dark was chosen draws its background rgb(13, 17, 23), not the website theme's dark rgb(0, 43, 54)",
  ]);
});

test("no terminal to check in dark mode is a problem", () => {
  const check = asExpected();
  check.dark.terminals = [];

  assert.deepEqual(colorModeProblems(check), ["colour modes: the dashboard had no terminal to check once Dark was chosen"]);
});

test("choosing Light and finding a page, the menu or a terminal still dark is a problem each", () => {
  const check = asExpected();
  check.light.menu = menu("dark", "fa-moon");
  check.light.dashboard.mode = "dark";
  check.light.terminals = terminals(DARK_TERMINAL);

  assert.deepEqual(colorModeProblems(check), [
    "colour modes: the menu checks dark, not light, once Light was chosen",
    "colour modes: the menu's button shows fa-moon, not fa-sun, once Light was chosen",
    "colour modes: the dashboard is dark, not light, once Light was chosen",
    ...["1", "2"].flatMap((id) => [
      `colour modes: terminal ${id} once Light was chosen has the xterm.js theme ${JSON.stringify(DARK_TERMINAL.theme)}, not the website theme's light one`,
      `colour modes: terminal ${id} once Light was chosen draws its background rgb(0, 43, 54), not the website theme's rgb(253, 246, 227)`,
    ]),
  ]);
});

test("System not following the system as it comes to prefer dark, and back to light, is a problem", () => {
  const check = asExpected();
  check.system.menu = menu("dark", "fa-moon");
  check.system.dark = { ...modes("light"), terminals: terminals(LIGHT_TERMINAL) };
  check.system.light.instructions.mode = "dark";

  const problems = colorModeProblems(check);
  assert.deepEqual(problems.slice(0, 4), [
    "colour modes: the menu checks dark, not system, once System was chosen",
    "colour modes: the menu's button shows fa-moon, not fa-circle-half-stroke, once System was chosen",
    "colour modes: the dashboard is light, not dark, in System once the system came to prefer dark",
    "colour modes: the instructions are light, not dark, in System once the system came to prefer dark",
  ]);
  assert.ok(problems.includes("colour modes: terminal 1 in System once the system came to prefer dark draws its background rgb(253, 246, 227), not the website theme's dark rgb(0, 43, 54)"));
  assert.equal(problems.at(-1), "colour modes: the instructions are dark, not light, in System once the system came back to prefer light");
});

test("a next session not showing the choice, or showing it only once its page has begun, is a problem of each page", () => {
  const check = asExpected();
  check.next.dashboard = { mode: "light", beforeBody: true, checked: "system" };
  check.next.instructions.beforeBody = false;
  check.next.instructionsWindow = { mode: null, beforeBody: null };
  check.next.terminalWindow.terminals[0].background = "rgb(253, 246, 227)";

  assert.deepEqual(colorModeProblems(check), [
    "colour modes: the next session's dashboard is light, not dark, the choice made in the session before",
    "colour modes: the next session's menu checks system, not dark",
    "colour modes: the next session's instructions in the dashboard set their mode only once their body had begun, not before their first paint",
    "colour modes: the next session's instructions in a window of their own are in no mode, not dark, the choice made in the session before",
    "colour modes: terminal 1 on the next session's terminal page in a window of its own draws its background rgb(253, 246, 227), not the website theme's dark rgb(0, 43, 54)",
  ]);
});

test("a next session that could not be checked is a problem", () => {
  const check = asExpected();
  check.next = { error: "the portal answered HTTP 503" };

  assert.deepEqual(colorModeProblems(check), ["colour modes: the next session could not be checked: the portal answered HTTP 503"]);
});

test("a check that failed part way reports why, and what it checked before", () => {
  const check = asExpected();
  delete check.next;
  delete check.system;
  delete check.light;
  check.error = "no item Dark in the menu";

  assert.deepEqual(colorModeProblems(check), ["colour modes: could not be checked to the end: no item Dark in the menu"]);
});

test("an element missing from the page it is read on is a problem, not a colour", () => {
  const check = asExpected();
  check.dark.colours[3] = { page: "instructions", element: "clickable action's header", selector: ".clickable-action__header", missing: true };

  assert.deepEqual(colorModeProblems(check), ["colour modes: the instructions show no clickable action's header (.clickable-action__header) to read in dark mode"]);
});

test("luminance runs from black to white, and a transparent colour has none", () => {
  assert.equal(luminance("rgb(0, 0, 0)"), 0);
  assert.equal(luminance("rgb(255, 255, 255)"), 1);
  assert.ok(Math.abs(luminance("rgb(13, 17, 23)") - 0.0058) < 0.0005);
  assert.ok(Number.isNaN(luminance("rgba(0, 0, 0, 0)")));
  assert.ok(Number.isNaN(luminance("transparent")));
});

test("luminance reads the color(srgb ...) form Chrome gives a color-mix() colour", () => {
  assert.equal(luminance("color(srgb 1 1 1)"), 1);
  assert.equal(luminance("color(srgb 0 0 0 / 0.5)"), 0);
  assert.ok(Math.abs(luminance("color(srgb 0.137255 0.0933333 0.255686)") - luminance("rgb(35, 23.8, 65.2)")) < 0.0001);
  assert.ok(luminance("color(srgb 0.159137 0.141333 0.0962353)") < 0.2);
  assert.ok(Number.isNaN(luminance("color(srgb 0 0 0 / 0)")));
  assert.ok(Number.isNaN(luminance("color(display-p3 1 1 1)")));
});

test("a fixture checks the colour modes only when it names the page with clickable actions to read them on", () => {
  assert.equal(readColorModeCheck(undefined), null);
  assert.equal(readColorModeCheck("01-action-icons"), "01-action-icons");
  assert.throws(() => readColorModeCheck(true), /colorModes must be the slug of an instruction page/);
  assert.throws(() => readColorModeCheck(""), /colorModes must be the slug of an instruction page/);
});

test("the report says what the check saw, or how many problems it found", () => {
  assert.deepEqual(colorModeLines(asExpected()), [
    "- Colour modes: the menu offered Light, Dark and System; Dark switched the dashboard, the instructions and terminals 1, 2; System followed the system to dark and back; Light gave back the theme's light terminals",
    "- Colour modes: the next session, dss05-dashboard-styling-w01-s002, showed Dark from its first paint on its dashboard, its instructions and its terminal page",
  ]);

  const check = asExpected();
  check.next = { error: "timed out" };
  assert.deepEqual(colorModeLines(check), ["- Colour modes: 1 problem, among the fixture's problems"]);
});

test("the website theme declares light and dark modes in both style sheets, and gives dark values", () => {
  const styles = colorModeStyles();
  for (const css of [styles.dashboard, styles.instructions]) assert.match(css, /^:root \{ --educates-color-modes: light dark; \}$/m);
  assert.match(styles.dashboard, /\[data-bs-theme="dark"\] \{\n  --educates-terminal-background: #002b36;\n/);
  assert.match(styles.instructions, /\[data-bs-theme="dark"\] \{ --educates-page-background: #556b2f; \}/);
});

test("the button's tooltip showing over the open menu is a problem", () => {
  const check = asExpected();
  check.dark.tooltipOverMenu = "Light or dark mode";

  assert.deepEqual(colorModeProblems(check), ['colour modes: the menu\'s button shows its tooltip "Light or dark mode" over the open menu']);
});

test("a menu left open once an item is chosen is a problem, as is a menu open before any choice", () => {
  const check = asExpected();
  check.start.menu.open = true;
  check.dark.menu.open = true;
  check.light.menu.open = true;

  assert.deepEqual(colorModeProblems(check), [
    "colour modes: the menu is open at the start, before anything was chosen",
    "colour modes: the menu stays open once Dark was chosen",
    "colour modes: the menu stays open once Light was chosen",
  ]);
});
