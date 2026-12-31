// Moves a colour in lightness alone, in OKLCH, in which two colours of one
// lightness look as light as each other whatever their hues.

import { linearLightToHex, oklabToLinearLight } from "./color.ts";
import { linearLight, rgbOf } from "./contrast.ts";

// `color` as it is when it `passes`, or else darker or lighter, only as far as
// it takes to pass. It keeps its hue, and as much of its chroma as sRGB has at
// its new lightness. Black or white, whichever it moves toward, has to pass.
export function shiftLightness(
  color: string,
  toward: "darker" | "lighter",
  passes: (color: string) => boolean,
): string {
  if (passes(color)) return color;
  const [lightness, a, b] = oklabOf(color);
  const at = (l: number) => fittingColor(l, a, b);
  return at(nearestPassing(lightness, toward === "darker" ? 0 : 1, (l) => passes(at(l))));
}

// The value closest to `failing` which `passes`, on the way to `passing`, found
// by halving what is between them.
function nearestPassing(failing: number, passing: number, passes: (value: number) => boolean): number {
  for (let step = 0; step < 16; step += 1) {
    const middle = (failing + passing) / 2;
    if (passes(middle)) passing = middle;
    else failing = middle;
  }
  return passing;
}

// The colour of a lightness, with the chroma of `a` and `b` or the most of it
// that sRGB has there.
function fittingColor(lightness: number, a: number, b: number): string {
  const at = (share: number) => oklabToLinearLight(lightness, a * share, b * share);
  const fits = (share: number) => at(share).every((channel) => channel > -tolerance && channel < 1 + tolerance);
  return linearLightToHex(at(fits(1) ? 1 : nearestPassing(1, 0, fits)));
}

// Less than what tells two colours of eight bits a channel apart.
const tolerance = 0.0001;

// The lightness and the two colour axes of OKLab, with the matrices of its
// definition (https://bottosson.github.io/posts/oklab/).
function oklabOf(color: string): [lightness: number, a: number, b: number] {
  const [red, green, blue] = linearLight(rgbOf(color));
  const l = Math.cbrt(0.4122214708 * red + 0.5363325363 * green + 0.0514459929 * blue);
  const m = Math.cbrt(0.2119034982 * red + 0.6806995451 * green + 0.1073969566 * blue);
  const s = Math.cbrt(0.0883024619 * red + 0.2817188376 * green + 0.6299787005 * blue);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}
