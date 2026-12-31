// Measures the colours a test finds in a Theme, from the definitions of the
// Web Content Accessibility Guidelines and of OKLab, apart from the tool's own
// code for them.

// Red, green and blue of a colour written as "#rrggbb", in linear light.
function linear(color: string): [number, number, number] {
  const channels = /^#([\da-f]{2})([\da-f]{2})([\da-f]{2})$/.exec(color)?.slice(1);
  if (!channels) throw new Error(`${color} isn't written as #rrggbb`);
  const [red, green, blue] = channels.map((digits) => {
    const value = parseInt(digits, 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return [red, green, blue];
}

// The contrast ratio of two colours
// (https://www.w3.org/TR/WCAG22/#dfn-contrast-ratio).
export function contrast(a: string, b: string): number {
  const [darker, lighter] = [a, b]
    .map((color) => {
      const [red, green, blue] = linear(color);
      return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    })
    .sort((x, y) => x - y);
  return (lighter + 0.05) / (darker + 0.05);
}

// The lightness, from 0 to 1, the chroma and the hue in degrees of a colour in
// OKLCH (https://bottosson.github.io/posts/oklab/).
export function oklch(color: string): { lightness: number; chroma: number; hue: number } {
  const [red, green, blue] = linear(color);
  const l = Math.cbrt(0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue);
  const m = Math.cbrt(0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue);
  const s = Math.cbrt(0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue);
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const b = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return {
    lightness: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    chroma: Math.hypot(a, b),
    hue: ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360,
  };
}
