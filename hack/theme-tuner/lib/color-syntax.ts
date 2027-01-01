// Whether a value is written as a colour, as CSS Color Module Levels 4 and 5
// have it (https://www.w3.org/TR/css-color-4/ and
// https://www.w3.org/TR/css-color-5/). It takes every form a web browser reads,
// many of which lib/colors.ts can't work out the colour of. It uses nothing of
// Node's, so a page can load it too.

import { namedColors } from "../brand/color-names.ts";
import { unsettingKeywords } from "./cascade.ts";
import { hexColor } from "./colors.ts";

// A part of a value, which is a function with what is in its brackets, or a
// number, a word or a mark by itself, in lower case.
interface Part {
  text: string;
  args?: Part[];
}

// What a function which is replaced before the value is read is called. What it
// gives is only known in the page.
const replaced = /^(?:var|env|attr|if|inherit|--.*)$/;

const words = new Set([
  ...namedColors.keys(),
  ..."transparent currentcolor".split(" "),
  // The keywords which every property takes: those which leave one unset, and
  // the one which goes back to the value of the rule before.
  ...unsettingKeywords,
  "revert-rule",
  // The colours of the system, those which are deprecated included.
  ...("accentcolor accentcolortext activetext buttonborder buttonface buttontext canvas canvastext field fieldtext " +
    "graytext highlight highlighttext linktext mark marktext selecteditem selecteditemtext visitedtext activeborder " +
    "activecaption appworkspace background buttonhighlight buttonshadow captiontext inactiveborder inactivecaption " +
    "inactivecaptiontext infobackground infotext menu menutext scrollbar threeddarkshadow threedface threedhighlight " +
    "threedlightshadow threedshadow window windowframe windowtext -webkit-link -webkit-activelink " +
    "-webkit-focus-ring-color").split(" "),
]);

// The channels of each colour function: their names, and whether each is a hue,
// which takes an angle where the others take a percentage.
const channelsOf: Record<string, { names: string; hue?: number }> = {
  rgb: { names: "rgb" },
  rgba: { names: "rgb" },
  hsl: { names: "hsl", hue: 0 },
  hsla: { names: "hsl", hue: 0 },
  hwb: { names: "hwb", hue: 0 },
  lab: { names: "lab" },
  lch: { names: "lch", hue: 2 },
  oklab: { names: "lab" },
  oklch: { names: "lch", hue: 2 },
};

const xyzSpaces = ["xyz", "xyz-d50", "xyz-d65"];
const rgbSpaces = ["srgb", "srgb-linear", "display-p3", "display-p3-linear", "a98-rgb", "prophoto-rgb", "rec2020"];
const hueSpaces = ["hsl", "hwb", "lch", "oklch"];
const mixSpaces = [...xyzSpaces, ...rgbSpaces, ...hueSpaces, "lab", "oklab"];

// Why a value can't be a colour, to follow "since", or undefined when it can,
// or when that isn't known before the page has it.
export function colorProblem(value: string): string | undefined {
  const text = value.replace(/\/\*[^]*?\*\//g, " ").toLowerCase();
  // An escape can stand for any character of a name.
  if (text.includes("\\")) return undefined;
  const parts = partsOf(text);
  if (holdsReplaced(parts) || (parts.length === 1 && isColorPart(parts[0]))) return undefined;
  return parts.length > 1 ? "it is more than one value, and a colour is a single one" : "it isn't a colour";
}

function partsOf(text: string): Part[] {
  const pieces = text.matchAll(/(-{0,2}[a-z_][\w-]*)\(|[-+]?(?:\d*\.)?\d+(?:e[-+]?\d+)?(?:%|[a-z]+)?|#?[\w-]+|[^\s]/g);
  return partsUntilClosed();

  function partsUntilClosed(): Part[] {
    const parts: Part[] = [];
    for (let piece = pieces.next(); !piece.done && piece.value[0] !== ")"; piece = pieces.next()) {
      const [text, name] = piece.value;
      parts.push(name ? { text: name, args: partsUntilClosed() } : { text });
    }
    return parts;
  }
}

function holdsReplaced(parts: Part[]): boolean {
  return parts.some(({ text, args }) => args && (replaced.test(text) || holdsReplaced(args)));
}

function isColorPart({ text, args }: Part): boolean {
  if (!args) return words.has(text) || hexColor.test(text);
  if (text === "color-mix") return isMix(splitAt(",", args));
  if (text === "light-dark") return isListOfColors(splitAt(",", args), 2);
  // Earlier drafts have a word after the colour.
  if (text === "contrast-color") return args.length > 0 && isColorPart(args[0]) && args.slice(1).every(isWord);
  const isRelative = args[0]?.text === "from";
  if (isRelative && !(args[1] && isColorPart(args[1]))) return false;
  const rest = isRelative ? args.slice(2) : args;
  if (text === "alpha") return isRelative && rest[0]?.text === "/" && isWithOpacity([[], rest.slice(1)], "", isRelative);
  if (text === "color") return isInSpace(rest, isRelative);
  if (!Object.hasOwn(channelsOf, text)) return false;
  const { names, hue } = channelsOf[text];
  if (rest.some((part) => part.text === ",")) return !isRelative && isLegacy(splitAt(",", rest), names);
  return isWithOpacity(splitAt("/", rest), names, isRelative, hue);
}

// Three channels, and after a slash the opacity where it is given.
function isWithOpacity(sides: Part[][], names: string, isRelative: boolean, hue?: number): boolean {
  const [channels, opacity, ...others] = sides;
  const known = isRelative ? [...names, "alpha"] : [];
  return (
    others.length === 0 &&
    channels.length === names.length &&
    channels.every((part, index) => isChannel(part, known, index === hue)) &&
    (opacity === undefined || (opacity.length === 1 && isChannel(opacity[0], known)))
  );
}

function isInSpace([space, ...rest]: Part[], isRelative: boolean): boolean {
  const names = xyzSpaces.includes(space?.text) ? "xyz" : rgbSpaces.includes(space?.text) ? "rgb" : undefined;
  return names !== undefined && isWithOpacity(splitAt("/", rest), names, isRelative);
}

// The older form of rgb() and hsl(), with a comma after each.
function isLegacy(items: Part[][], names: string): boolean {
  if ((names !== "rgb" && names !== "hsl") || items.length < 3 || items.length > 4) return false;
  if (items.some((item) => item.length !== 1 || item[0].text === "none")) return false;
  if (!items.every(([part], index) => isChannel(part, [], names === "hsl" && index === 0))) return false;
  // Those of rgb() are all numbers or all percentages, and of hsl() the last two
  // are percentages.
  const ofOneKind = items.slice(names === "hsl" ? 1 : 0, 3).filter(([{ args }]) => !args);
  const percentages = ofOneKind.filter(([{ text }]) => text.endsWith("%")).length;
  return percentages === ofOneKind.length || (names === "rgb" && percentages === 0);
}

function isChannel({ text, args }: Part, names: string[], isHue = false): boolean {
  // A calculation, or another function which gives a number.
  if (args) return !isColorPart({ text, args });
  if (text === "none" || names.includes(text)) return true;
  const [, unit] = /^[-+]?(?:\d*\.)?\d+(?:e[-+]?\d+)?(%|[a-z]*)$/.exec(text) ?? [];
  return unit === "" || (isHue ? ["deg", "grad", "rad", "turn"].includes(unit) : unit === "%");
}

// The colours of a mix, each with its share where it has one, after the space
// they are mixed in where that is given.
function isMix(items: Part[][]): boolean {
  const isGiven = items[0][0]?.text === "in";
  const colors = isGiven ? items.slice(1) : items;
  const isSpaceKnown = !isGiven || isMixSpace(items[0].slice(1).map(({ text }) => text));
  return isSpaceKnown && colors.length > 0 && colors.every(isMixed);
}

function isMixSpace([space, way, hue, ...others]: string[]): boolean {
  if (!mixSpaces.includes(space) || others.length > 0) return false;
  if (way === undefined) return true;
  return hueSpaces.includes(space) && /^(?:shorter|longer|increasing|decreasing)$/.test(way) && hue === "hue";
}

function isMixed(item: Part[]): boolean {
  const shares = item.filter((part) => !isColorPart(part));
  const isShare = ({ text, args }: Part) => args !== undefined || (/^\+?[\d.]+%$/.test(text) && parseFloat(text) <= 100);
  return item.length - shares.length === 1 && shares.length <= 1 && shares.every(isShare);
}

function isListOfColors(items: Part[][], length: number): boolean {
  return items.length === length && items.every((item) => item.length === 1 && isColorPart(item[0]));
}

function isWord({ text, args }: Part): boolean {
  return !args && /^[a-z-]+$/.test(text);
}

function splitAt(mark: string, parts: Part[]): Part[][] {
  const items: Part[][] = [[]];
  for (const part of parts) {
    if (part.text === mark) items.push([]);
    else items.at(-1)!.push(part);
  }
  return items;
}
