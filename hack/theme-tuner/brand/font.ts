// Openly licensed fonts, from Google Fonts. Its catalogue, the google/fonts
// repository, files each family under the folder of its licence, so a family
// it holds is openly licensed. The files come from the CSS2 API, which serves
// more families than the catalogue holds, so it is only asked for a family
// which was found there.

// The services' addresses. Under the catalogue's, each licence has a folder,
// which holds one for each family.
export const googleFonts = {
  catalogue: "https://raw.githubusercontent.com/google/fonts/main",
  css2Api: "https://fonts.googleapis.com/css2",
};

export interface OpenFont {
  // The family's name, as the catalogue spells it.
  name: string;
  // The catalogue's code for its licence: OFL, APACHE2 or UFL.
  licence: string;
  // The lowest and highest weight of a variable family's weight axis.
  weightAxis?: [number, number];
}

export interface FontFile {
  // A name for the file, such as "open-sans.woff2".
  name: string;
  // The lowest and highest weight it covers.
  weights: [number, number];
  // Where it is served.
  address: string;
}

const licenceFolders = ["ofl", "apache", "ufl"];

// The most a request may take, in milliseconds.
const requestTimeout = 30_000;

// The CSS2 API answers each user agent in the formats it reads, and only a
// browser's in WOFF2, with a file for each subset.
const browserUserAgent =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";

// The family the catalogue holds under `family`'s name, whatever its case and
// spacing, or undefined when it holds none.
export async function findOpenFont(family: string, catalogue: string): Promise<OpenFont | undefined> {
  const familyFolder = family.toLowerCase().replace(/[^a-z0-9]/g, "");
  for (const folder of licenceFolders) {
    const address = `${catalogue.replace(/\/$/, "")}/${folder}/${familyFolder}/METADATA.pb`;
    const { status, body } = await get(address);
    if (status === 404) continue;
    if (status !== 200) throw new Error(`${address} answered ${status}`);
    const metadata = body.toString();
    const name = fieldOf(metadata, "name");
    const licence = fieldOf(metadata, "license");
    if (name === undefined || licence === undefined) throw new Error(`${address} names no family or licence`);
    return { name, licence, weightAxis: weightAxisOf(metadata) };
  }
  return undefined;
}

// The files which hold the latin subset of `font` in `weights`: one for a
// variable family, and otherwise one for each of the weights it has of them.
export async function fontFilesOf(font: OpenFont, weights: number[], css2Api: string): Promise<FontFile[]> {
  const sorted = [...new Set(weights)].sort((a, b) => a - b);
  let request = sorted.join(";");
  if (font.weightAxis) {
    const [axisMin, axisMax] = font.weightAxis;
    const [min, max] = [sorted[0], sorted.at(-1)!].map((weight) => Math.min(Math.max(weight, axisMin), axisMax));
    request = min === max ? `${min}` : `${min}..${max}`;
  }
  const address = `${css2Api}?family=${encodeURIComponent(font.name).replace(/%20/g, "+")}:wght@${request}`;
  const { status, body } = await get(address, { "User-Agent": browserUserAgent });
  if (status === 400) throw new Error(`Google Fonts serves ${font.name} in none of the weights ${sorted.join(", ")}`);
  if (status !== 200) throw new Error(`${address} answered ${status}`);
  const files = latinFilesOf(body.toString(), css2Api);
  if (files.length === 0) throw new Error(`Google Fonts serves no latin subset of ${font.name} in WOFF2`);
  return files.map(({ address, weights: [min, max] }) => ({
    name: `${fileNameOf(font.name)}${min === max ? `-${min}` : ""}.woff2`,
    weights: [min, max],
    address,
  }));
}

export async function downloadFont({ address }: FontFile): Promise<Buffer> {
  const { status, body } = await get(address);
  if (status !== 200) throw new Error(`${address} answered ${status}`);
  if (body.subarray(0, 4).toString("latin1") !== "wOF2") throw new Error(`${address} isn't a WOFF2 font`);
  return body;
}

// The weights a file covers, as `font-weight` gives them, such as "400 700".
export function fontWeightOf([min, max]: [number, number]): string {
  return min === max ? `${min}` : `${min} ${max}`;
}

// The rule which loads a file of `family` from the address `url`.
export function fontFaceOf(family: string, weights: [number, number], url: string): string {
  return `@font-face {
  font-family: "${family}";
  src: url("${url}") format("woff2");
  font-weight: ${fontWeightOf(weights)};
  font-display: swap;
}
`;
}

async function get(address: string, headers: Record<string, string> = {}): Promise<{ status: number; body: Buffer }> {
  try {
    const response = await fetch(address, { headers, signal: AbortSignal.timeout(requestTimeout) });
    return { status: response.status, body: Buffer.from(await response.arrayBuffer()) };
  } catch (error) {
    const { message, cause } = error as Error;
    throw new Error(`${address} can't be read: ${(cause instanceof Error && cause.message) || message}`);
  }
}

// The value of the field `name` of a METADATA.pb, which the text format of
// protocol buffers writes as `name: "value"` or `name: value`.
function fieldOf(metadata: string, name: string): string | undefined {
  const match = metadata.match(new RegExp(`^${name}:\\s*(?:"((?:[^"\\\\]|\\\\.)*)"|(\\S+))\\s*$`, "m"));
  return match ? (match[1] ?? match[2]) : undefined;
}

// The weight axis of a METADATA.pb, from its `axes` block whose tag is wght.
function weightAxisOf(metadata: string): [number, number] | undefined {
  for (const [, indented] of metadata.matchAll(/^axes\s*\{([^}]*)\}/gm)) {
    const block = indented.replace(/^\s+/gm, "");
    if (fieldOf(block, "tag") !== "wght") continue;
    const [min, max] = [Number(fieldOf(block, "min_value")), Number(fieldOf(block, "max_value"))];
    if (Number.isFinite(min) && Number.isFinite(max)) return [min, max];
  }
  return undefined;
}

// The files of the latin subset a stylesheet of the CSS2 API names, one for
// each address, with the weights of every rule which loads it.
function latinFilesOf(stylesheet: string, css2Api: string): Omit<FontFile, "name">[] {
  const weightsByAddress = new Map<string, number[]>();
  for (const [, subset, rule] of stylesheet.matchAll(/\/\*\s*([\w-]+)\s*\*\/\s*@font-face\s*\{([^}]*)\}/g)) {
    if (subset !== "latin") continue;
    const source = rule.match(/src:\s*url\(\s*['"]?([^'")]+)['"]?\s*\)\s*format\(\s*['"]woff2['"]\s*\)/)?.[1];
    const weight = rule.match(/font-weight:\s*([\d\s]+);/)?.[1];
    if (!source || !weight) continue;
    const address = new URL(source, css2Api).href;
    const weights = weight.trim().split(/\s+/).map(Number);
    weightsByAddress.set(address, [...(weightsByAddress.get(address) ?? []), ...weights]);
  }
  return [...weightsByAddress].map(([address, weights]) => ({
    address,
    weights: [Math.min(...weights), Math.max(...weights)],
  }));
}

// A family's name as its files have it, as "open-sans" for Open Sans.
function fileNameOf(family: string): string {
  return family
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}
