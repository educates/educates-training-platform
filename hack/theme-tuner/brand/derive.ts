// The theme tokens a brand's colours give a Theme of Educates, in its light
// mode and its dark one. A colour stays as the brand has it where it reads
// well, and otherwise moves in lightness alone, only as far as it must.
//
// What a colour is measured against is Educates' own, which the caller gives.

import { contrastRatio, rgbOf } from "./contrast.ts";
import { shiftLightness } from "./lightness.ts";

export interface BrandColors {
  // As "#rrggbb", in lower case.
  brandColor: string;
}

// What the colours of a Theme meet on the pages of Educates.
export interface Educates {
  // The dark text of its light mode, as "#rrggbb".
  ink: string;
}

// The value of each token, by its name, in the order to write them.
export type TokenValues = Record<string, string>;

// Text needs this contrast on its background, as level AA of the Web Content
// Accessibility Guidelines has it
// (https://www.w3.org/TR/WCAG22/#contrast-minimum).
const textContrast = 4.5;

const white = "#ffffff";

export function deriveTokens(
  { brandColor }: BrandColors,
  { ink }: Educates,
): { light: TokenValues; dark: TokenValues } {
  const { color, text } = readable(brandColor, ink);
  const tokens = { "--educates-color-accent": color, "--educates-color-on-accent": text };
  return { light: tokens, dark: tokens };
}

// A background and the text on it: white or `ink`, whichever has more contrast.
// When that is too little, the background moves away from the text.
function readable(background: string, ink: string): { color: string; text: string } {
  const text = contrast(white, background) >= contrast(ink, background) ? white : ink;
  const color = shiftLightness(
    background,
    text === white ? "darker" : "lighter",
    (color) => contrast(text, color) >= textContrast,
  );
  return { color, text };
}

function contrast(a: string, b: string): number {
  return contrastRatio(rgbOf(a), rgbOf(b));
}
