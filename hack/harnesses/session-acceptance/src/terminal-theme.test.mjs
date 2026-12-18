import assert from "node:assert/strict";
import { test } from "node:test";
import { describeTerminalTheme, terminalThemeProblems } from "./terminal-theme.mjs";
import { themeFiles } from "./theme.mjs";

// The xterm.js theme and font size the run's website theme gives terminals,
// and the background the dashboard draws with it.
const THEMED = {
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

// xterm.js's own black and white, which a terminal has without the theme.
const UNTHEMED = { theme: {}, fontSize: 15, background: "rgb(0, 0, 0)" };

const terminal = (id, drawn) => ({ id, ...drawn });

const FULL_SCREEN_TRIP = { available: true, entered: true, left: true };

test("terminals that draw with the theme before and after a trip through full screen are no problem", () => {
  const check = {
    before: [terminal("1", THEMED), terminal("2", THEMED)],
    fullScreen: FULL_SCREEN_TRIP,
    after: [terminal("1", THEMED), terminal("2", THEMED)],
  };

  assert.deepEqual(terminalThemeProblems(check), []);
});

test("a terminal that leaves full screen in xterm.js's black and white is a problem of that terminal after full screen", () => {
  const check = {
    before: [terminal("1", THEMED), terminal("2", THEMED)],
    fullScreen: FULL_SCREEN_TRIP,
    after: [terminal("1", THEMED), terminal("2", { theme: { background: "#000000", foreground: "#ffffff", cursor: "#ffffff" }, fontSize: 14, background: "rgb(0, 0, 0)" })],
  };

  assert.deepEqual(terminalThemeProblems(check), [
    'terminal theme: terminal 2 after a trip through full screen has the xterm.js theme {"background":"#000000","foreground":"#ffffff","cursor":"#ffffff"}, not the website theme\'s',
    "terminal theme: terminal 2 after a trip through full screen draws its background rgb(0, 0, 0), not the website theme's rgb(253, 246, 227)",
  ]);
});

test("a terminal that ignores the theme is a problem as the walk left it, and its font size is one too", () => {
  const check = {
    before: [terminal("1", UNTHEMED)],
    fullScreen: FULL_SCREEN_TRIP,
    after: [terminal("1", THEMED)],
  };

  assert.deepEqual(terminalThemeProblems(check), [
    "terminal theme: terminal 1 as the walk left it has the xterm.js theme {}, not the website theme's",
    "terminal theme: terminal 1 as the walk left it has the font size 15, not the website theme's 14",
    "terminal theme: terminal 1 as the walk left it draws its background rgb(0, 0, 0), not the website theme's rgb(253, 246, 227)",
  ]);
});

test("a terminal not yet drawn, as one in a tab never shown, is judged by its options alone", () => {
  const hidden = { ...THEMED, background: null };
  const check = {
    before: [terminal("1", THEMED), terminal("3", hidden)],
    fullScreen: FULL_SCREEN_TRIP,
    after: [terminal("1", THEMED), terminal("3", hidden)],
  };

  assert.deepEqual(terminalThemeProblems(check), []);
});

test("a dashboard with no terminal drawn has nothing to show the theme with", () => {
  const none = { before: [], fullScreen: FULL_SCREEN_TRIP, after: [] };
  const hidden = { before: [terminal("1", { ...THEMED, background: null })], fullScreen: FULL_SCREEN_TRIP, after: [terminal("1", { ...THEMED, background: null })] };

  assert.deepEqual(terminalThemeProblems(none), ["terminal theme: the dashboard drew no terminal as the walk left it"]);
  assert.deepEqual(terminalThemeProblems(hidden), ["terminal theme: the dashboard drew no terminal as the walk left it"]);
});

test("a trip through full screen that can't be made, or never ends, leaves the terminals after it unchecked", () => {
  const before = [terminal("1", THEMED)];
  const trips = [
    { available: false },
    { available: true, entered: false, left: false },
    { available: true, entered: true, left: false },
  ];

  assert.deepEqual(
    trips.map((fullScreen) => terminalThemeProblems({ before, fullScreen, after: [] })),
    [
      ["terminal theme: the dashboard shows no full screen button"],
      ["terminal theme: clicking the full screen button did not enter full screen"],
      ["terminal theme: clicking the full screen button again did not leave full screen"],
    ],
  );
});

test("a check that failed is a problem of its own", () => {
  assert.deepEqual(terminalThemeProblems({ error: "Execution context was destroyed" }), [
    "terminal theme: could not be checked: Execution context was destroyed",
  ]);
});

test("the website theme sets the terminal tokens on :root in the dashboard's style sheet, after the run's marker", () => {
  const css = themeFiles("run-1")["workshop-dashboard.css"];

  assert.match(css, /--session-acceptance-theme: "run-1";/);
  assert.match(
    css,
    /:root \{\n  --educates-terminal-background: #fdf6e3;\n  --educates-terminal-foreground: #073642;\n  --educates-terminal-cursor: #d33682;\n  --educates-terminal-selection-background: #eee8d5;\n  --educates-terminal-red: #dc322f;\n  --educates-terminal-bright-blue: #268bd2;\n  --educates-terminal-font-size: 14px;\n\}/,
  );
  assert.doesNotMatch(themeFiles("run-1")["training-portal.css"], /--educates-terminal-/);
});

test("the report describes a check by the terminals that kept the theme, or by its problems", () => {
  const passed = { before: [terminal("1", THEMED), terminal("2", THEMED)], fullScreen: FULL_SCREEN_TRIP, after: [terminal("1", THEMED), terminal("2", THEMED)] };
  const failed = { before: [terminal("1", UNTHEMED)], fullScreen: { available: false } };

  assert.equal(describeTerminalTheme(passed), "terminals 1, 2 had the theme's colours and font size as the walk left them and after a trip through full screen");
  assert.equal(describeTerminalTheme(failed), "4 problems, among the fixture's problems");
  assert.equal(describeTerminalTheme({ error: "timeout" }), "could not be checked: timeout");
});
