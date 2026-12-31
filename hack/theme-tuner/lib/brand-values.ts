// The values chosen for a brand, which a draft is made from.

import { parseColor } from "../brand/color.ts";
import type { BrandColors } from "../brand/derive.ts";
import { genericFamilies } from "../brand/font-candidates.ts";

export interface BrandValues extends BrandColors {
  // The font families of the text and of the headings, by their names.
  font?: string;
  headingFont?: string;
  // The corners of cards and of controls such as buttons, as CSS lengths.
  cardRadius?: string;
  controlRadius?: string;
}

interface Kind {
  // What a value has to be, with an example.
  needs: string;
  // The value as a stylesheet takes it, or undefined when it isn't one.
  read(value: string): string | undefined;
}

const color: Kind = { needs: 'an opaque colour, such as "#0f766e"', read: parseColor };

const font: Kind = {
  needs: 'the name of one font family, such as "Open Sans"',
  read(value) {
    const name = value.trim();
    return /^[^"'\\,;{}\p{C}]+$/u.test(name) && !genericFamilies.has(name.toLowerCase()) ? name : undefined;
  },
};

const radius: Kind = {
  needs: 'a length, such as "6px" or "0.5rem"',
  read(value) {
    const length = value.trim().toLowerCase();
    // Educates works out other radii from these with calc(), which doesn't take
    // a 0 without a unit for a length.
    if (/^0?\.?0+$/.test(length)) return "0px";
    return /^\d*\.?\d+(?:px|r?em|r?ex|r?ch|pt|pc|mm|cm|in|%)$/.test(length) ? length : undefined;
  },
};

const kinds: Record<keyof BrandValues, Kind> = {
  brandColor: color,
  headerColor: color,
  font,
  headingFont: font,
  cardRadius: radius,
  controlRadius: radius,
};

// Refuses a value which isn't of its kind, naming it as `name`.
export function readBrandValue(key: keyof BrandValues, value: unknown, name: string): string {
  const read = typeof value === "string" ? kinds[key].read(value) : undefined;
  if (read === undefined) throw new Error(`${name} is ${JSON.stringify(value)}, and has to be ${kinds[key].needs}`);
  return read;
}
