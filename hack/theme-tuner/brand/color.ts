// CSS colours, as CSS Color Module Level 4 defines them
// (https://www.w3.org/TR/css-color-4/), read as "#rrggbb" in lowercase. It
// reads hex colours, the named colours, rgb(), rgba(), hsl(), hsla(), hwb(),
// oklab() and oklch(). A colour that isn't opaque, transparent, currentColor
// and the other colour functions, such as lab() or color(), read as no colour.

import { namedColors } from "./color-names.ts";

const colorFunctions = ["rgb", "rgba", "hsl", "hsla", "hwb", "oklab", "oklch"];

// The colours in a declaration's value, in order, as "#rrggbb", leaving out
// what url() holds and every colour that isn't opaque.
export function colorsIn(value: string): string[] {
  const colors: string[] = [];
  const pattern = /url\([^)]*\)|#[0-9a-fA-F]+\b|([a-zA-Z-]+)\(([^()]*)\)|-?[a-zA-Z][a-zA-Z0-9-]*/g;
  for (const match of value.matchAll(pattern)) {
    const color = match[0].startsWith("url(") ? undefined : parseColor(match[0]);
    if (color) colors.push(color);
  }
  return colors;
}

// `text`, one colour, as "#rrggbb", or undefined when it isn't an opaque
// colour this module reads.
export function parseColor(text: string): string | undefined {
  const value = text.trim().toLowerCase();
  if (value.startsWith("#")) return parseHex(value.slice(1));
  const named = namedColors.get(value);
  if (named) return named;
  const call = /^([a-z]+)\((.*)\)$/.exec(value);
  if (!call || !colorFunctions.includes(call[1])) return undefined;
  const [name, body] = [call[1], call[2]];
  const { channels, alpha } = channelsAndAlphaOf(body);
  if (channels.length !== 3 || (alpha !== undefined && number(alpha, 1) < 1)) return undefined;
  let rgb: number[] | undefined;
  switch (name) {
    case "rgb":
    case "rgba":
      rgb = channels.map((channel) => number(channel, 255) / 255);
      break;
    case "hsl":
    case "hsla":
      rgb = hslToRgb(hue(channels[0]), number(channels[1], 100) / 100, number(channels[2], 100) / 100);
      break;
    case "hwb":
      rgb = hwbToRgb(hue(channels[0]), number(channels[1], 100) / 100, number(channels[2], 100) / 100);
      break;
    case "oklab":
      rgb = oklabToRgb(number(channels[0], 1), number(channels[1], 0.4), number(channels[2], 0.4));
      break;
    case "oklch": {
      const [lightness, chroma, angle] = [number(channels[0], 1), number(channels[1], 0.4), hue(channels[2])];
      const radians = (angle * Math.PI) / 180;
      rgb = oklabToRgb(lightness, chroma * Math.cos(radians), chroma * Math.sin(radians));
      break;
    }
  }
  if (!rgb || rgb.some((channel) => Number.isNaN(channel))) return undefined;
  return hexOf(rgb.map((channel) => channel * 255));
}

// The colour of three channels from 0 to 255, as "#rrggbb".
export function hexOf(channels: number[]): string {
  return `#${channels.map(hexByte).join("")}`;
}

function parseHex(digits: string): string | undefined {
  if (!/^[0-9a-f]+$/.test(digits)) return undefined;
  if (digits.length === 3 || digits.length === 4) {
    if (digits.length === 4 && digits[3] !== "f") return undefined;
    return `#${[...digits.slice(0, 3)].map((digit) => digit + digit).join("")}`;
  }
  if (digits.length === 6) return `#${digits}`;
  if (digits.length === 8) return digits.slice(6) === "ff" ? `#${digits.slice(0, 6)}` : undefined;
  return undefined;
}

// A colour function's arguments: its three channels and its alpha, in the
// legacy syntax of commas or the modern one of spaces and a slash.
function channelsAndAlphaOf(body: string): { channels: string[]; alpha: string | undefined } {
  if (body.includes(",")) {
    const parts = body.split(",").map((part) => part.trim());
    return { channels: parts.slice(0, 3), alpha: parts[3] };
  }
  const [channels, alpha] = body.split("/").map((part) => part.trim());
  return { channels: channels.split(/\s+/).filter(Boolean), alpha };
}

// A channel's number, a percentage taking `full` as 100%, and none as 0.
function number(text: string, full: number): number {
  if (text === "none") return 0;
  if (text.endsWith("%")) return (parseFloat(text) / 100) * full;
  return parseFloat(text);
}

// A hue's angle in degrees.
function hue(text: string): number {
  if (text === "none") return 0;
  const angle = parseFloat(text);
  if (text.endsWith("grad")) return angle * 0.9;
  if (text.endsWith("rad")) return (angle * 180) / Math.PI;
  if (text.endsWith("turn")) return angle * 360;
  return angle;
}

function hexByte(channel: number): string {
  return Math.round(Math.min(255, Math.max(0, channel)))
    .toString(16)
    .padStart(2, "0");
}

// The specification's hslToRgb, in its "Converting HSL Colors to sRGB".
function hslToRgb(hueDegrees: number, saturation: number, lightness: number): number[] {
  const h = ((hueDegrees % 360) + 360) % 360;
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const a = saturation * Math.min(lightness, 1 - lightness);
    return lightness - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [f(0), f(8), f(4)];
}

// The specification's hwbToRgb, in its "Converting HWB Colors to sRGB".
function hwbToRgb(hueDegrees: number, whiteness: number, blackness: number): number[] {
  if (whiteness + blackness >= 1) {
    const gray = whiteness / (whiteness + blackness);
    return [gray, gray, gray];
  }
  return hslToRgb(hueDegrees, 1, 0.5).map((channel) => channel * (1 - whiteness - blackness) + whiteness);
}

// OKLab to gamma-encoded sRGB. A colour outside sRGB is clipped to it.
function oklabToRgb(lightness: number, a: number, b: number): number[] {
  return oklabToLinearLight(lightness, a, b).map(encoded);
}

// OKLab to the channels of sRGB in linear light, with the matrices of OKLab's
// definition (https://bottosson.github.io/posts/oklab/). A colour outside sRGB
// has a channel below 0 or above 1.
export function oklabToLinearLight(lightness: number, a: number, b: number): number[] {
  const l = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

// The colour of three channels of sRGB in linear light, as "#rrggbb".
export function linearLightToHex(channels: number[]): string {
  return hexOf(channels.map((channel) => encoded(channel) * 255));
}

// A channel in linear light as sRGB encodes it, after it is clipped to sRGB.
function encoded(channel: number): number {
  const clipped = Math.min(1, Math.max(0, channel));
  return clipped <= 0.0031308 ? 12.92 * clipped : 1.055 * clipped ** (1 / 2.4) - 0.055;
}
