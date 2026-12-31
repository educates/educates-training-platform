// The theme tokens a brand's colours give a Theme of Educates, in its light
// mode and its dark one. A colour stays as the brand has it where it reads
// well, and otherwise moves in lightness alone, only as far as it must.
//
// What a colour is measured against is Educates' own, which the caller gives.

import { hexOf } from "./color.ts";
import { contrastRatio, rgbOf, type Rgb } from "./contrast.ts";
import { shiftLightness } from "./lightness.ts";

// Each as "#rrggbb", in lower case.
export interface BrandColors {
  brandColor: string;
  headerColor?: string;
}

// What the colours of a Theme meet on the pages of Educates.
export interface Educates {
  // The dark text of its light mode, as "#rrggbb".
  ink: string;
  light: EducatesMode;
  dark: EducatesMode;
}

// Educates mixes the accent into some of its colours, so those are given for
// an accent, as "#rrggbb".
export interface EducatesMode {
  // The backgrounds of its pages.
  pages: Rgb[];
  // The backgrounds links stand on, those of its pages included.
  linkBackgrounds(accent: string): Rgb[];
  // The value of its header's token, and the colour that gives the header.
  header: string;
  headerColor(accent: string): Rgb;
  // The same of the token for the text of its notes, and their background.
  noteInk: string;
  noteInkColor(accent: string): Rgb;
  noteBackground(accent: string): Rgb;
}

// The value of each token, by its name, in the order to write them.
export type TokenValues = Record<string, string>;

// Text needs this contrast on its background, and a shape such as a button's
// against what is around it, as level AA of the Web Content Accessibility
// Guidelines has them (https://www.w3.org/TR/WCAG22/#contrast-minimum and
// https://www.w3.org/TR/WCAG22/#non-text-contrast).
const textContrast = 4.5;
const shapeContrast = 3;

const white = "#ffffff";

const accentToken = "--educates-color-accent";
const noteInkToken = "--educates-admonition-note-ink";

export function deriveTokens(brand: BrandColors, educates: Educates): { light: TokenValues; dark: TokenValues } {
  const [light, dark] = [lightTokens(brand, educates), darkTokens(brand, educates)];
  const lightInk = noteInk(light[accentToken], "darker", educates.light);
  const darkInk = noteInk(dark[accentToken], "lighter", educates.dark);
  if (lightInk === educates.light.noteInk && darkInk === educates.dark.noteInk) return { light, dark };
  // Dark mode would keep a light value set alone, so each mode has one, which is
  // Educates' own where that reads well.
  return { light: { ...light, [noteInkToken]: lightInk }, dark: { ...dark, [noteInkToken]: darkInk } };
}

// In light mode the text on a button is enough to find it by, so the accent
// doesn't have to stand out from the pages.
function lightTokens({ brandColor, headerColor }: BrandColors, { ink, light }: Educates): TokenValues {
  const accent = readableBackground(brandColor, ink);
  const header = headerColor === undefined ? undefined : readableBackground(headerColor, ink);
  return {
    ...accentTokens(accent, linksFrom(accent.color, "darker", light)),
    ...headerTokens(header ?? ownHeader(light, accent.color, ink)),
  };
}

// In dark mode the accent only ever lightens, until it stands out from the
// pages, and then until dark text reads well on it where white doesn't. A
// header light enough to need dark text would glare, so Educates' own takes its
// place.
function darkTokens({ brandColor, headerColor }: BrandColors, { ink, dark }: Educates): TokenValues {
  const visible = shiftLightness(brandColor, "lighter", (color) =>
    dark.pages.every((page) => contrast(color, page) >= shapeContrast),
  );
  const text = contrast(white, visible) >= textContrast ? white : ink;
  const accent = { color: shiftLightness(visible, "lighter", (color) => contrast(text, color) >= textContrast), text };
  const header = headerColor === undefined ? undefined : readableBackground(headerColor, ink);
  return {
    ...accentTokens(accent, linksFrom(accent.color, "lighter", dark)),
    ...headerTokens(header?.text === white ? header : ownHeader(dark, accent.color, ink)),
  };
}

// A background, by its colour or its token's value, and the text on it.
interface Background {
  color: string;
  text: string;
}

// `color` with the text which is clearer on it, darker or lighter where that
// doesn't read well yet.
function readableBackground(color: string, ink: string): Background {
  const text = clearerText(color, ink);
  const passes = (background: string) => contrast(text, background) >= textContrast;
  return { color: shiftLightness(color, text === white ? "darker" : "lighter", passes), text };
}

function ownHeader(mode: EducatesMode, accent: string, ink: string): Background {
  return { color: mode.header, text: clearerText(mode.headerColor(accent), ink) };
}

// White or `ink`, whichever has more contrast on a background.
function clearerText(background: string | Rgb, ink: string): string {
  return contrast(white, background) >= contrast(ink, background) ? white : ink;
}

// The accent as text, readable on every background links stand on.
function linksFrom(accent: string, toward: "darker" | "lighter", mode: EducatesMode): string {
  const backgrounds = mode.linkBackgrounds(accent);
  return shiftLightness(accent, toward, (color) =>
    backgrounds.every((background) => contrast(color, background) >= textContrast),
  );
}

// The text of a note, which Educates mixes from the accent: the value of its
// token where that reads well, or else its colour, darker or lighter.
function noteInk(accent: string, toward: "darker" | "lighter", mode: EducatesMode): string {
  const background = mode.noteBackground(accent);
  const passes = (color: string | Rgb) => contrast(color, background) >= textContrast;
  const own = mode.noteInkColor(accent);
  return passes(own) ? mode.noteInk : shiftLightness(hexOf(own.map((channel) => channel / 255)), toward, passes);
}

// Bootstrap's classes read the triplet of a colour, which CSS can't compute
// from it, so each has its triplet beside it.
function accentTokens({ color, text }: Background, links: string): TokenValues {
  return {
    [accentToken]: color,
    "--bs-primary-rgb": rgbOf(color).join(", "),
    "--educates-color-accent-strong": links,
    "--bs-link-color-rgb": rgbOf(links).join(", "),
    "--educates-color-on-accent": text,
  };
}

function headerTokens({ color, text }: Background): TokenValues {
  return { "--educates-color-header": color, "--educates-color-on-header": text };
}

function contrast(a: string | Rgb, b: string | Rgb): number {
  const [first, second] = [a, b].map((color) => (typeof color === "string" ? rgbOf(color) : color));
  return contrastRatio(first, second);
}
