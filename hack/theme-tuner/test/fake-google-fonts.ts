// A fake of the two Google Fonts services `font` reads, on one server of the
// loopback address: the catalogue, as the google/fonts repository serves each
// family's METADATA.pb under the folder of its licence, and the CSS2 API,
// which answers with a stylesheet for the user agent asking, and serves the
// font files the stylesheet names. Both answer in the real services' shapes.

import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

export interface FakeFamily {
  // The family's name. The CSS2 API matches it exactly, and the catalogue
  // files it in lower case without spaces, as "opensans".
  name: string;
  // The catalogue's folder for its licence, or none for a family outside the
  // catalogue, such as one the CSS2 API serves under a licence of its own.
  folder?: "ofl" | "apache" | "ufl";
  // The lowest and highest weight of a variable family's weight axis.
  weightAxis?: [number, number];
  // The weights of a static family.
  weights?: number[];
  // The size of each of its font files in bytes, 2048 unless given.
  fileSize?: number;
  // A weight whose file answers 503.
  failsAt?: number;
  // Whether its files answer with a page in place of a font.
  servesPages?: boolean;
}

export interface FakeGoogleFonts {
  // The services' addresses, as options of `font`.
  options: string[];
  // The bytes of the font file served at `path`, such as
  // /s/inter/latin.woff2, for a test to compare a download with.
  fileAt(path: string): Buffer;
  stop(): Promise<void>;
}

// The subsets the CSS2 API serves, in its order, the latin one last.
const subsets = ["cyrillic", "latin-ext", "latin"];

const licences = { ofl: "OFL", apache: "APACHE2", ufl: "UFL" };

const folderName = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "");

// A family's METADATA.pb, in the shape the google/fonts repository writes.
function metadataOf(family: FakeFamily): string {
  const lines = [`name: "${family.name}"`, `designer: "A Designer"`, `license: "${licences[family.folder!]}"`];
  lines.push(`category: "SANS_SERIF"`);
  for (const weight of family.weightAxis ? [400] : (family.weights ?? [])) {
    lines.push("fonts {", `  name: "${family.name}"`, `  style: "normal"`, `  weight: ${weight}`, "}");
  }
  lines.push(...subsets.map((subset) => `subsets: "${subset}"`));
  if (family.weightAxis) {
    const [min, max] = family.weightAxis;
    lines.push("axes {", `  tag: "opsz"`, `  min_value: 14.0`, `  max_value: 32.0`, "}");
    lines.push("axes {", `  tag: "wght"`, `  min_value: ${min}.0`, `  max_value: ${max}.0`, "}");
  }
  return `${lines.join("\n")}\n`;
}

// Where a family's files are served: under /s/ for one in the catalogue, and
// under /l/ for one outside it, as the real API does.
const filesPathOf = (family: FakeFamily) => `/${family.folder ? "s" : "l"}/${folderName(family.name)}/`;

// A font file of `size` bytes, which starts with WOFF2's signature or
// TrueType's and then its own path, so that no two files are the same.
function fontFileOf(path: string, size: number): Buffer {
  const signature = path.endsWith(".woff2") ? Buffer.from("wOF2") : Buffer.from([0, 1, 0, 0]);
  const bytes = Buffer.alloc(size);
  Buffer.concat([signature, Buffer.from(path)]).copy(bytes);
  return bytes;
}

// The rules the CSS2 API answers with for `family` in the weights `request`
// names, such as "400..700" or "400;700", or undefined where it answers 400.
// A browser that reads WOFF2 gets a rule for each subset, after the subset's
// name. Any other user agent gets TrueType, without subsets.
function stylesheetOf(origin: string, family: FakeFamily, request: string, browser: boolean): string | undefined {
  let faces: { weight: string; fileWeight?: number }[];
  const range = request.match(/^(\d+)\.\.(\d+)$/);
  if (range) {
    const [min, max] = [Number(range[1]), Number(range[2])];
    if (!family.weightAxis || min >= max || min < family.weightAxis[0] || max > family.weightAxis[1]) return undefined;
    faces = [{ weight: `${min} ${max}` }];
  } else {
    const asked = request.split(";").map(Number);
    const [min, max] = family.weightAxis ?? [];
    const served = asked.filter((weight) =>
      family.weightAxis ? weight >= min! && weight <= max! : family.weights?.includes(weight),
    );
    const inOrder = asked.every((weight, index) => index === 0 || weight > asked[index - 1]);
    if (!inOrder || served.length === 0) return undefined;
    faces = served.map((weight) => ({ weight: `${weight}`, fileWeight: weight }));
  }
  const rules = faces.flatMap(({ weight, fileWeight }) =>
    (browser ? subsets : [undefined]).map((subset) => {
      const suffix = fileWeight === undefined ? "" : `-${fileWeight}`;
      const file = `${filesPathOf(family)}${subset ?? "all"}${suffix}.${browser ? "woff2" : "ttf"}`;
      return [
        ...(subset ? [`/* ${subset} */`] : []),
        "@font-face {",
        `  font-family: '${family.name}';`,
        "  font-style: normal;",
        `  font-weight: ${weight};`,
        `  src: url(${origin}${file}) format('${browser ? "woff2" : "truetype"}');`,
        ...(subset ? ["  unicode-range: U+0000-00FF;"] : []),
        "}",
      ].join("\n");
    }),
  );
  return `${rules.join("\n")}\n`;
}

// Starts the fake, serving `families`, on a free port.
export async function startFakeGoogleFonts(families: FakeFamily[]): Promise<FakeGoogleFonts> {
  const familyAt = (path: string) => families.find((family) => path.startsWith(filesPathOf(family)));
  const fileAt = (path: string) => fontFileOf(path, familyAt(path)?.fileSize ?? 2048);
  let origin = "";

  const server = createServer((request, response) => {
    const answer = (status: number, type: string, body: string | Buffer) =>
      response.writeHead(status, { "Content-Type": type }).end(body);
    const url = new URL(request.url ?? "/", origin);
    const [, folder, name] = url.pathname.match(/^\/catalogue\/(\w+)\/([a-z0-9]+)\/METADATA\.pb$/) ?? [];
    if (folder) {
      const family = families.find((family) => family.folder === folder && folderName(family.name) === name);
      if (family) answer(200, "text/plain", metadataOf(family));
      else answer(404, "text/plain", "404: Not Found");
      return;
    }
    if (url.pathname === "/css2") {
      const [name, axes] = (url.searchParams.get("family") ?? "").split(":");
      const family = families.find((family) => family.name === name);
      const weights = axes?.match(/^wght@(.+)$/)?.[1];
      const browser = /Chrome\/\d+/.test(request.headers["user-agent"] ?? "");
      const stylesheet = family && weights && stylesheetOf(origin, family, weights, browser);
      if (stylesheet) answer(200, "text/css", stylesheet);
      else answer(400, "text/html", "<!DOCTYPE html><title>400: Font family not found</title>");
      return;
    }
    const family = familyAt(url.pathname);
    if (!family) answer(404, "text/plain", "404: Not Found");
    else if (family.failsAt && url.pathname.includes(`-${family.failsAt}.`)) answer(503, "text/plain", "");
    else if (family.servesPages) answer(200, "text/html", "<!DOCTYPE html><title>Sign in</title>");
    else answer(200, "font/woff2", fileAt(url.pathname));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    options: ["--catalogue", `${origin}/catalogue`, "--css2-api", `${origin}/css2`],
    fileAt,
    stop: () => new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve()))),
  };
}
