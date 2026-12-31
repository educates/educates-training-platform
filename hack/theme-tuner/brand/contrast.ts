// The contrast of two colours.

// Red, green and blue, from 0 to 255. A colour mixed from others can have
// fractions.
export type Rgb = [red: number, green: number, blue: number];

// The channels of a colour written as "#rrggbb".
export function rgbOf(color: string): Rgb {
  const [red, green, blue] = [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16));
  return [red, green, blue];
}

// The ratio of two colours, from 1 to 21, as the Web Content Accessibility
// Guidelines define it (https://www.w3.org/TR/WCAG22/#dfn-contrast-ratio).
export function contrastRatio(a: Rgb, b: Rgb): number {
  const [darker, lighter] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (lighter + 0.05) / (darker + 0.05);
}

// The channels in linear light, from 0 to 1.
export function linearLight(color: Rgb): Rgb {
  const [red, green, blue] = color.map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return [red, green, blue];
}

function luminance(color: Rgb): number {
  const [red, green, blue] = linearLight(color);
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}
