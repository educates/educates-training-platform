// The values chosen for a brand, which a draft is made from, and the file which
// keeps them. The file is JSON, which can also have comments, so that it can say
// why each was chosen, and a comma after the last value.

import { readFile } from "node:fs/promises";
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

interface ValueKind {
  // What a value has to be, with an example.
  needs: string;
  // The value as a stylesheet takes it, or undefined when it isn't one.
  read(value: string): string | undefined;
}

const color: ValueKind = { needs: 'an opaque colour, such as "#0f766e"', read: parseColor };

const font: ValueKind = {
  needs: 'the name of one font family, such as "Open Sans"',
  read(value) {
    const name = value.trim();
    return /^[^"'\\,;{}\p{C}]+$/u.test(name) && !genericFamilies.has(name.toLowerCase()) ? name : undefined;
  },
};

const radius: ValueKind = {
  needs: 'a length, such as "6px" or "0.5rem"',
  read(value) {
    const length = value.trim().toLowerCase();
    // Educates works out other radii from these with calc(), which doesn't take
    // a 0 without a unit for a length.
    if (/^0?\.?0+$/.test(length)) return "0px";
    return /^\d*\.?\d+(?:px|r?em|r?ex|r?ch|r?lh|v[wh]|vmin|vmax|pt|pc|mm|cm|in|%)$/.test(length) ? length : undefined;
  },
};

const kinds: Record<keyof BrandValues, ValueKind> = {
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

// Refuses a file with a key which isn't one of a brand's, or a value which isn't
// of its kind, naming each of them.
export async function readBrandFile(path: string): Promise<Partial<BrandValues>> {
  const text = withoutComments(await readFile(path, "utf8"));
  const keys = Object.keys(kinds) as (keyof BrandValues)[];
  const values: Partial<BrandValues> = {};
  const mistakes: string[] = [];
  for (const [key, value] of Object.entries(parseObject(path, text))) {
    const place = `${path}:${lineOf(key, text)}: `;
    const known = keys.find((name) => name === key);
    if (known === undefined) {
      const all = new Intl.ListFormat("en-GB").format(keys);
      mistakes.push(`${place}${key} isn't one of a brand's keys, which are ${all}`);
      continue;
    }
    try {
      values[known] = readBrandValue(known, value, `${place}${key}`);
    } catch (error) {
      mistakes.push((error as Error).message);
    }
  }
  if (mistakes.length > 0) throw new Error(mistakes.join("\n"));
  return values;
}

function parseObject(path: string, text: string): object {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new Error(`${path} isn't valid JSON: ${(error as Error).message}`);
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error(`${path} has to hold an object, such as { "brandColor": "#0f766e" }`);
  }
  return parsed;
}

// The JSON without its comments, and without a comma after the last value.
// Spaces take their place, so that what is left stays on its line.
function withoutComments(text: string): string {
  const blank = (pattern: RegExp, from: string) =>
    from.replace(pattern, (found) => (found.startsWith('"') ? found : found.replace(/[^\n]/g, " ")));
  const string = String.raw`"(?:[^"\\\n]|\\.)*"`;
  const uncommented = blank(new RegExp(String.raw`${string}|//[^\n]*|/\*[^]*?\*/`, "g"), text);
  return blank(new RegExp(String.raw`${string}|,(?=\s*\})`, "g"), uncommented);
}

function lineOf(key: string, text: string): number {
  const index = text.search(new RegExp(String.raw`${RegExp.escape(JSON.stringify(key))}\s*:`));
  return text.slice(0, index).split("\n").length;
}
