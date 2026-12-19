// The terminal tokens of the run's website theme, and the check that the
// workshop dashboard's terminals draw with them, as the walk left the
// dashboard and again after a trip through full screen, which leaves them
// with the theme's colours on version 4.

import { isDeepStrictEqual } from "node:util";
import { sleep } from "./timing.mjs";

// Every colour key of xterm.js's theme that a terminal token sets.
export const TERMINAL_KEYS = [
  "background", "foreground", "cursor", "cursorAccent", "selectionBackground",
  "black", "red", "green", "yellow", "blue", "magenta", "cyan", "white",
  "brightBlack", "brightRed", "brightGreen", "brightYellow", "brightBlue", "brightMagenta", "brightCyan", "brightWhite",
];

// terminalToken returns the token that sets a key of xterm.js's theme: the
// key in kebab case after --educates-terminal-, as for selectionBackground,
// --educates-terminal-selection-background.
export function terminalToken(key) {
  return `--educates-terminal-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;
}

// xtermTheme returns the xterm.js theme that terminal tokens give, a key for
// each colour token set.
export function xtermTheme(tokens) {
  return Object.fromEntries(TERMINAL_KEYS.filter((key) => terminalToken(key) in tokens).map((key) => [key, tokens[terminalToken(key)]]));
}

// cssRgb returns a colour written as #rrggbb as getComputedStyle gives it.
export function cssRgb(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
  return `rgb(${r}, ${g}, ${b})`;
}

const BACKGROUND_TOKEN = "--educates-terminal-background";
const FONT_SIZE_TOKEN = "--educates-terminal-font-size";

// terminalBackground returns the background the dashboard draws a terminal
// with, from terminal tokens that set it.
export function terminalBackground(tokens) {
  return cssRgb(tokens[BACKGROUND_TOKEN]);
}

// The terminal tokens the theme's workshop-dashboard.css sets on :root: some
// colours, the others left to xterm.js, and the font size.
export const TERMINAL_TOKENS = {
  "--educates-terminal-background": "#fdf6e3",
  "--educates-terminal-foreground": "#073642",
  "--educates-terminal-cursor": "#d33682",
  "--educates-terminal-selection-background": "#eee8d5",
  "--educates-terminal-red": "#dc322f",
  "--educates-terminal-bright-blue": "#268bd2",
  [FONT_SIZE_TOKEN]: "14px",
};

// terminalTokensCss returns the rule the theme's workshop-dashboard.css
// sets the terminal tokens with.
export function terminalTokensCss() {
  const declarations = Object.entries(TERMINAL_TOKENS).map(([name, value]) => `  ${name}: ${value};`);
  return `:root {\n${declarations.join("\n")}\n}\n`;
}

// The xterm.js theme and font size the terminal tokens give each terminal,
// with every key the tokens leave unset left out, and the background the
// dashboard then draws a terminal with.
export const EXPECTED_TERMINAL = {
  theme: xtermTheme(TERMINAL_TOKENS),
  fontSize: Number.parseFloat(TERMINAL_TOKENS[FONT_SIZE_TOKEN]),
  background: terminalBackground(TERMINAL_TOKENS),
};

const FULL_SCREEN_BUTTON = "#fullscreen-button";

// readTerminals returns, for each terminal of the dashboard's script, its
// xterm.js theme and font size, and the background colour of the viewport
// xterm.js draws it in, or null for a terminal not drawn yet, such as one in
// a tab never shown.
export function readTerminals(page) {
  return page.evaluate(() =>
    Object.entries(window.educates?.terminals?.sessions ?? {}).map(([id, { terminal }]) => {
      const viewport = terminal?.element?.querySelector(".xterm-viewport");
      return {
        id,
        theme: terminal?.options?.theme ?? null,
        fontSize: terminal?.options?.fontSize ?? null,
        background: viewport ? getComputedStyle(viewport).backgroundColor : null,
      };
    }),
  );
}

// fullScreenIs waits up to ten seconds for the page to be in full screen, or
// out of it, and returns whether it got there.
function fullScreenIs(page, wanted) {
  return page
    .waitForFunction((w) => !!document.fullscreenElement === w, { timeout: 10_000 }, wanted)
    .then(() => true)
    .catch(() => false);
}

// tripThroughFullScreen clicks the dashboard's full screen button to enter
// full screen and again to leave it, as the workshop user does. The
// dashboard hides the button where the browser can't go full screen.
async function tripThroughFullScreen(page) {
  const available = await page.$eval(FULL_SCREEN_BUTTON, (b) => !!b.offsetParent).catch(() => false);
  if (!available) return { available };
  await page.click(FULL_SCREEN_BUTTON);
  const entered = await fullScreenIs(page, true);
  if (!entered) return { available, entered, left: false };
  await sleep(1000);
  await page.click(FULL_SCREEN_BUTTON);
  const left = await fullScreenIs(page, false);
  if (!left) await page.evaluate(() => document.exitFullscreen()).catch(() => {});
  await sleep(1000);
  return { available, entered, left };
}

// checkTerminalTheme reads the dashboard's terminals, takes them through
// full screen and back, and reads them again.
export async function checkTerminalTheme(page) {
  try {
    const before = await readTerminals(page);
    const fullScreen = await tripThroughFullScreen(page);
    const after = fullScreen.left ? await readTerminals(page) : [];
    return { before, fullScreen, after };
  } catch (e) {
    return { error: String(e.message || e).slice(0, 200) };
  }
}

// terminalThemeProblems lists what a check found of terminals not drawing
// with the website theme's terminal tokens.
export function terminalThemeProblems(check, expected = EXPECTED_TERMINAL) {
  if (check.error) return [`terminal theme: could not be checked: ${check.error}`];
  const problems = terminalProblems(check.before, "as the walk left it", expected);
  if (!check.before.some((t) => t.background !== null)) problems.push("the dashboard drew no terminal as the walk left it");
  const trip = check.fullScreen;
  if (!trip.available) problems.push("the dashboard shows no full screen button");
  else if (!trip.entered) problems.push("clicking the full screen button did not enter full screen");
  else if (!trip.left) problems.push("clicking the full screen button again did not leave full screen");
  else problems.push(...terminalProblems(check.after, "after a trip through full screen", expected));
  return problems.map((p) => `terminal theme: ${p}`);
}

// terminalProblems says how each terminal, when, lacks the xterm.js theme,
// font size and background expected.
export function terminalProblems(terminals, when, expected = EXPECTED_TERMINAL) {
  const problems = [];
  for (const t of terminals) {
    if (!isDeepStrictEqual(t.theme, expected.theme)) {
      problems.push(`terminal ${t.id} ${when} has the xterm.js theme ${JSON.stringify(t.theme)}, not the website theme's`);
    }
    if (t.fontSize !== expected.fontSize) {
      problems.push(`terminal ${t.id} ${when} has the font size ${t.fontSize}, not the website theme's ${expected.fontSize}`);
    }
    if (t.background !== null && t.background !== expected.background) {
      problems.push(`terminal ${t.id} ${when} draws its background ${t.background}, not the website theme's ${expected.background}`);
    }
  }
  return problems;
}

// describeTerminalTheme describes a check's result in a phrase.
export function describeTerminalTheme(check) {
  if (check.error) return `could not be checked: ${check.error}`;
  const problems = terminalThemeProblems(check).length;
  if (problems) return `${problems} problem${problems === 1 ? "" : "s"}, among the fixture's problems`;
  const ids = check.before.map((t) => t.id).join(", ");
  return `terminals ${ids} had the theme's colours and font size as the walk left them and after a trip through full screen`;
}

// terminalThemeStep checks a version 4 dashboard's terminals, on the walk's
// page, into the fixture's result. A 3.x dashboard takes no terminal tokens.
export async function terminalThemeStep({ platform, page, result, log }) {
  if (platform.major === "3") return;
  result.terminalTheme = await checkTerminalTheme(page);
  log("terminal-theme", result.terminalTheme);
  result.problems.push(...terminalThemeProblems(result.terminalTheme));
}
