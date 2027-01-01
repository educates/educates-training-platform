// Colours, read from their values as a web browser reads them, and the contrast
// between two of them. It uses nothing of Node's, so a page can load it too.

import { hexOf, parseColor } from "../brand/color.ts";
import { namedColors } from "../brand/color-names.ts";
import { contrastRatio as ratioOf, type Rgb } from "../brand/contrast.ts";

export interface Color {
  channels: Rgb;
  // The opacity, from 0 to 1.
  alpha: number;
}

// A colour in hexadecimal notation, in either case.
export const hexColor = /^#(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i;

// The colour a value gives, or undefined for one which isn't a colour or is
// written in a way not read here. It reads hexadecimal values, names, rgb(),
// hsl(), color-mix() in sRGB, and opaque hwb(), oklab() and oklch(), with any
// reference to a custom property already replaced by its value.
export function readColor(value: string): Color | undefined {
  const text = value.trim().replace(/\s+/g, " ").toLowerCase();
  if (text === "transparent") return { channels: [0, 0, 0], alpha: 0 };
  const hex = hexColor.exec(namedColors.get(text) ?? text)?.[0].slice(1);
  if (hex) return readHex(hex);
  const [, name, args] = /^([a-z-]+)\((.*)\)$/.exec(text) ?? [];
  if (name === "rgb" || name === "rgba") return readRgb(args);
  if (name === "hsl" || name === "hsla") return readHsl(args);
  if (name === "color-mix") return colorOfMix(args);
  const opaque = name === "hwb" || name === "oklab" || name === "oklch" ? parseColor(text) : undefined;
  return opaque === undefined ? undefined : readHex(opaque.slice(1));
}

// A colour as the pages and the terminals both read it.
export function colorText({ channels, alpha }: Color): string {
  if (alpha < 1) return `rgba(${channels.map(Math.round).join(", ")}, ${Number(alpha.toFixed(3))})`;
  return hexOf(channels);
}

// What two colours which look the same have in common, however their values are
// written.
export function comparableColor({ channels, alpha }: Color): string {
  return [...channels.map(Math.round), alpha].join(" ");
}

// A colour laid over another, as the page shows it.
export function over(top: Color, under: Color): Color {
  const alpha = top.alpha + under.alpha * (1 - top.alpha);
  return blend(top, top.alpha, under, under.alpha * (1 - top.alpha), alpha);
}

// The contrast ratio of two opaque colours, from 1 to 21.
export function contrastRatio(a: Color, b: Color): number {
  return ratioOf(a.channels, b.channels);
}

// A function's arguments, or a list's items, split at the commas outside any
// brackets.
export function splitAtCommas(text: string): string[] {
  const parts = [""];
  let depth = 0;
  for (const character of text) {
    if (character === "(") depth += 1;
    else if (character === ")") depth -= 1;
    if (character === "," && depth === 0) parts.push("");
    else parts[parts.length - 1] += character;
  }
  return parts.map((part) => part.trim());
}

// Two colours added by the weights given, which make up the opacity `alpha`.
function blend(a: Color, aWeight: number, b: Color, bWeight: number, alpha: number): Color {
  const channel = (index: 0 | 1 | 2) =>
    alpha === 0 ? 0 : (a.channels[index] * aWeight + b.channels[index] * bWeight) / alpha;
  return { channels: [channel(0), channel(1), channel(2)], alpha };
}

function readHex(digits: string): Color {
  const long = digits.length > 4 ? digits : digits.replace(/./g, "$&$&");
  const [red, green, blue, alpha = 255] = long.match(/../g)!.map((pair) => parseInt(pair, 16));
  return { channels: [red, green, blue], alpha: alpha / 255 };
}

function readRgb(args: string): Color | undefined {
  const { values, alpha, byCommas } = readArguments(args);
  // Separated by commas, they are all percentages or all numbers.
  if (byCommas && new Set(values.map(isPercentage)).size > 1) return undefined;
  return color(values.map((value) => readNumber(value, 255)), alpha);
}

const degrees: Record<string, number> = { "": 1, deg: 1, grad: 0.9, rad: 180 / Math.PI, turn: 360 };

function readHsl(args: string): Color | undefined {
  const { values, alpha, byCommas } = readArguments(args);
  if (values.length !== 3 || (byCommas && !values.slice(1).every(isPercentage))) return undefined;
  const [, angle, unit = ""] = /^(.*?)(deg|grad|rad|turn)?$/.exec(values[0])!;
  const hue = readNumber(angle, NaN) * degrees[unit];
  const [saturation, lightness] = values.slice(1).map((value) => limit(readNumber(value, 100), 100) / 100);
  const strength = saturation * Math.min(lightness, 1 - lightness);
  const channel = (offset: number) => {
    const turn = (((offset + hue / 30) % 12) + 12) % 12;
    return 255 * (lightness - strength * Math.max(-1, Math.min(turn - 3, 9 - turn, 1)));
  };
  return color([channel(0), channel(8), channel(4)], alpha);
}

// A mix as CSS Color Module Level 5 defines it
// (https://www.w3.org/TR/css-color-5/#color-mix), in sRGB alone.
function colorOfMix(args: string): Color | undefined {
  const [space, ...mixed] = splitAtCommas(args);
  if (space !== "in srgb" || mixed.length !== 2) return undefined;
  const [first, second] = mixed.map(readMixed);
  if (!first || !second) return undefined;
  const firstShare = first.share ?? 100 - (second.share ?? 50);
  const secondShare = second.share ?? 100 - firstShare;
  const sum = firstShare + secondShare;
  if (sum === 0) return undefined;
  const firstWeight = (firstShare / sum) * first.color.alpha;
  const secondWeight = (1 - firstShare / sum) * second.color.alpha;
  const { channels, alpha } = blend(first.color, firstWeight, second.color, secondWeight, firstWeight + secondWeight);
  return { channels, alpha: alpha * Math.min(sum / 100, 1) };
}

// One of the colours of a mix, with its share of it where it has one, before
// the colour or after it.
function readMixed(text: string): { color: Color; share?: number } | undefined {
  const [, before, value, after] = /^(?:(\d*\.?\d+)% )?(.*?)(?: (\d*\.?\d+)%)?$/.exec(text) ?? [];
  const color = readColor(value ?? "");
  if (!color || (before && after)) return undefined;
  const share = before ?? after;
  if (share === undefined) return { color };
  return parseFloat(share) <= 100 ? { color, share: parseFloat(share) } : undefined;
}

// The values and the opacity a colour function is given, separated by commas,
// or by spaces with a slash before the opacity.
function readArguments(args: string): { values: string[]; alpha: number; byCommas: boolean } {
  const byCommas = args.includes(",");
  const parts = args.split(byCommas ? "," : "/").map((part) => part.trim());
  const values = byCommas ? parts.slice(0, 3) : parts[0].split(" ");
  const [alpha = "1", ...rest] = parts.slice(byCommas ? 3 : 1);
  return { values, alpha: rest.length === 0 ? limit(readNumber(alpha, 1), 1) : NaN, byCommas };
}

function isPercentage(text: string): boolean {
  return text.endsWith("%");
}

// A number, or a percentage of `whole`, or NaN for anything else.
function readNumber(text: string, whole: number): number {
  const [, number, percent] = /^([-+]?\d*\.?\d+)(%?)$/.exec(text) ?? [];
  if (number === undefined) return NaN;
  return percent ? (parseFloat(number) / 100) * whole : parseFloat(number);
}

function limit(value: number, most: number): number {
  return Math.min(Math.max(value, 0), most);
}

// The colour of three channels and an opacity, or undefined when one of them
// couldn't be read.
function color(channels: number[], alpha: number): Color | undefined {
  if (channels.length !== 3 || [...channels, alpha].some(Number.isNaN)) return undefined;
  const [red, green, blue] = channels.map((channel) => limit(channel, 255));
  return { channels: [red, green, blue], alpha };
}
