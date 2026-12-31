// The theme tokens a brand's colours give a Theme of Educates, in its light
// mode and its dark one. A colour stays as the brand has it where it reads
// well, and otherwise moves in lightness alone, only as far as it must.
//
// What a colour is measured against is Educates' own, which the caller gives.

import { contrastRatio, rgbOf, type Rgb } from "./contrast.ts";
import { shiftLightness } from "./lightness.ts";

export interface BrandColors {
  // As "#rrggbb", in lower case.
  brandColor: string;
}

// What the colours of a Theme meet on the pages of Educates.
export interface Educates {
  // The dark text of its light mode, as "#rrggbb".
  ink: string;
  light: EducatesMode;
  dark: EducatesMode;
}

export interface EducatesMode {
  // The backgrounds of its pages.
  pages: Rgb[];
  // The backgrounds links stand on, those of its pages included. Educates
  // mixes the accent, given as "#rrggbb", into some of them.
  linkBackgrounds(accent: string): Rgb[];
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

export function deriveTokens(
  { brandColor }: BrandColors,
  educates: Educates,
): { light: TokenValues; dark: TokenValues } {
  return { light: lightTokens(brandColor, educates), dark: darkTokens(brandColor, educates) };
}

// In light mode the text on a button is enough to find it by, so the accent
// doesn't have to stand out from the pages.
function lightTokens(brandColor: string, { ink, light }: Educates): TokenValues {
  const text = clearerText(brandColor, ink);
  const accent = shiftLightness(brandColor, text === white ? "darker" : "lighter", readableUnder(text));
  return accentTokens(accent, text, linksFrom(accent, "darker", light));
}

// In dark mode the accent only ever lightens, until it stands out from the
// pages, and then until dark text reads well on it where white doesn't.
function darkTokens(brandColor: string, { ink, dark }: Educates): TokenValues {
  const visible = shiftLightness(brandColor, "lighter", (color) =>
    dark.pages.every((page) => contrastRatio(rgbOf(color), page) >= shapeContrast),
  );
  const clearer = clearerText(visible, ink);
  const text = readableUnder(clearer)(visible) ? clearer : ink;
  const accent = shiftLightness(visible, "lighter", readableUnder(text));
  return accentTokens(accent, text, linksFrom(accent, "lighter", dark));
}

// Bootstrap's classes read the triplet of a colour, which CSS can't compute
// from it, so each has its triplet beside it.
function accentTokens(accent: string, onAccent: string, links: string): TokenValues {
  return {
    "--educates-color-accent": accent,
    "--bs-primary-rgb": rgbOf(accent).join(", "),
    "--educates-color-accent-strong": links,
    "--bs-link-color-rgb": rgbOf(links).join(", "),
    "--educates-color-on-accent": onAccent,
  };
}

// The accent as text, readable on every background links stand on.
function linksFrom(accent: string, toward: "darker" | "lighter", mode: EducatesMode): string {
  const backgrounds = mode.linkBackgrounds(accent);
  return shiftLightness(accent, toward, (color) =>
    backgrounds.every((background) => contrastRatio(rgbOf(color), background) >= textContrast),
  );
}

// White or `ink`, whichever has more contrast on `background`.
function clearerText(background: string, ink: string): string {
  const [onWhite, onInk] = [white, ink].map((text) => contrastRatio(rgbOf(text), rgbOf(background)));
  return onWhite >= onInk ? white : ink;
}

function readableUnder(text: string): (background: string) => boolean {
  return (background) => contrastRatio(rgbOf(text), rgbOf(background)) >= textContrast;
}
