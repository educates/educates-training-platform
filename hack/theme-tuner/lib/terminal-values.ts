// Which values of the terminal tokens the dashboard's terminals can use. The
// dashboard hands each value to xterm.js as it is written, but for its var()
// references, which the web browser has replaced by then. xterm.js keeps its own
// default, with no error, for a value it can't read.

import { namedColors } from "../brand/color-names.ts";
import { hexColor } from "./colors.ts";

// The colours of xterm.js itself, which the terminals keep for each token left
// unset or blank, as version 5.5 has them in its ThemeService.ts.
export const terminalDefaults: ReadonlyMap<string, string> = new Map(
  Object.entries({
    background: "#000000",
    foreground: "#ffffff",
    cursor: "#ffffff",
    "cursor-accent": "#000000",
    "selection-background": "rgba(255, 255, 255, 0.3)",
    black: "#2e3436",
    red: "#cc0000",
    green: "#4e9a06",
    yellow: "#c4a000",
    blue: "#3465a4",
    magenta: "#75507b",
    cyan: "#06989a",
    white: "#d3d7cf",
    "bright-black": "#555753",
    "bright-red": "#ef2929",
    "bright-green": "#8ae234",
    "bright-yellow": "#fce94f",
    "bright-blue": "#729fcf",
    "bright-magenta": "#ad7fa8",
    "bright-cyan": "#34e2e2",
    "bright-white": "#eeeeec",
  }).map(([name, color]) => [`--educates-terminal-${name}`, color]),
);

// The colours which xterm.js reads by itself, beside those in hexadecimal
// notation. They can be transparent.
const rgbColor = /^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(?:,\s*(?:0|1|\d?\.\d+)\s*)?\)$/;

// The font size as the dashboard reads it.
const pixels = /^(\d*\.?\d+)px$/i;

// Whether the terminals can use a colour, given with every reference in it
// replaced. xterm.js leaves any colour but those it reads by itself to the
// browser, and takes it only when it is opaque. Whether it takes a mix depends
// on the browser, so a mix isn't one they can use.
export function isTerminalColor(value: string): boolean {
  return hexColor.test(value) || rgbColor.test(value) || isOpaqueColor(value.toLowerCase());
}

export function isTerminalFontSize(value: string): boolean {
  const size = pixels.exec(value);
  return size !== null && parseFloat(size[1]) > 0;
}

// Whether a value, in lower case, is a named colour, or a colour function of
// three channels, after its colour space for color(), with no transparency.
function isOpaqueColor(value: string): boolean {
  if (namedColors.has(value)) return true;
  const call = /^(?:(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(|color\([a-z][\w-]* )([^()]*)\)$/.exec(value);
  if (!call) return false;
  const [channels, alpha = "1", ...rest] = call[1].includes(",")
    ? splitLegacy(call[1])
    : call[1].split("/").map((part) => part.trim());
  const numbers = channels.split(" ").filter(Boolean);
  return (
    rest.length === 0 &&
    numbers.length === 3 &&
    numbers.every((number) => number === "none" || /^[-+]?\d*\.?\d+(?:%|deg|rad|grad|turn)?$/.test(number)) &&
    /^\d*\.?\d+%?$/.test(alpha) &&
    parseFloat(alpha) / (alpha.endsWith("%") ? 100 : 1) >= 1
  );
}

// The channels and the transparency of a colour function whose arguments are
// separated by commas.
function splitLegacy(args: string): string[] {
  const parts = args.split(",").map((part) => part.trim());
  return [parts.slice(0, 3).join(" "), ...parts.slice(3)];
}
