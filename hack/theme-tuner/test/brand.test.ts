import assert from "node:assert/strict";
import { test } from "node:test";
import { themeTuner } from "./command-line.ts";
import { serveSite } from "./site-server.ts";

// Where a candidate was found, as `brand` gives it.
interface Location {
  url: string;
  where: string;
  property?: string;
  via?: string;
}

interface Color {
  role: string;
  value: string;
  count: number;
  found: Location[];
}

interface Font {
  use: string;
  family: string;
  stack: string[];
  count: number;
  found: Location[];
  sources: { kind: string; url: string; declaredIn?: string; weight?: string; style?: string }[];
}

interface Radius {
  use: string;
  value: string;
  count: number;
  found: Location[];
}

// What became of an address the page links.
interface Outcome {
  url: string;
  status?: number;
  skipped?: string;
  error?: string;
}

// What `brand` prints.
interface Brand {
  url: string;
  page: { url: string; status?: number; textLength?: number };
  refusal: { kind: string; reason: string } | null;
  colors: Color[];
  fonts: Font[];
  radii: Radius[];
  manifest: Outcome | null;
  stylesheets: Outcome[];
}

// Runs `brand` on `args`, and returns what it prints, once its exit code is
// seen to be 0, as it is whatever the page answered.
async function brandOf(...args: string[]): Promise<Brand> {
  const run = await themeTuner("brand", ...args);
  assert.equal(run.stderr, "");
  assert.equal(run.code, 0);
  return JSON.parse(run.stdout) as Brand;
}

// The role, value and count of each colour, leaving out where it was found.
function roles(colors: Color[]): string[] {
  return colors.map(({ role, value, count }) => `${role} ${value} ${count}`);
}

test("a site's colours are listed by the role they play, with how often each plays it", async (t) => {
  const site = await serveSite(t, "corporate");
  const brand = await brandOf(`${site.origin}/`);
  assert.equal(brand.refusal, null);
  assert.deepEqual(roles(brand.colors), [
    "theme-color #0f766e 2",
    // A custom property counts as often as the styles use it.
    "custom-property #0f766e 4",
    "custom-property #134e4a 2",
    "custom-property #fafaf9 2",
    "custom-property #1c1917 1",
    "custom-property #ff0000 0",
    "button #0f766e 2",
    "button #134e4a 1",
    "link #0f766e 1",
    "link #134e4a 1",
    "header #ffffff 1",
    "background #fafaf9 3",
  ]);
});

test("each colour says where it was found, and through which custom property", async (t) => {
  const site = await serveSite(t, "corporate");
  const { colors } = await brandOf(`${site.origin}/`);
  const css = `${site.origin}/css/main.css`;
  const found = (role: string, value: string) =>
    colors.find((color) => color.role === role && color.value === value)?.found;

  assert.deepEqual(found("theme-color", "#0f766e"), [
    { url: `${site.origin}/`, where: 'meta name="theme-color"' },
    { url: `${site.origin}/site.webmanifest`, where: "theme_color" },
  ]);
  assert.deepEqual(found("custom-property", "#0f766e"), [{ url: css, where: ":root", property: "--ov-teal-700" }]);
  assert.deepEqual(found("button", "#0f766e"), [
    { url: css, where: ".btn-primary", property: "background-color", via: "--ov-teal-700" },
    { url: css, where: ".btn-primary", property: "border", via: "--ov-teal-700" },
  ]);
  assert.deepEqual(found("header", "#ffffff"), [{ url: css, where: ".site-header", property: "background-color" }]);
  assert.deepEqual(found("background", "#fafaf9"), [
    { url: css, where: "html", property: "background-color", via: "--ov-sand-50" },
    { url: css, where: "body", property: "background", via: "--ov-sand-50" },
    { url: `${site.origin}/site.webmanifest`, where: "background_color" },
  ]);
});

test("only the colours a screen shows in the light scheme are listed, those in the page itself included", async (t) => {
  const site = await serveSite(t, "two-modes");
  const { colors } = await brandOf(`${site.origin}/`);
  assert.deepEqual(roles(colors), [
    "theme-color #1d4ed8 2",
    "custom-property #1d4ed8 2",
    "button #1d4ed8 1",
    "link #1d4ed8 1",
    "header #f1f5f9 1",
    "header #e0e7ff 1",
    "background #ffffff 1",
  ]);
  assert.deepEqual(colors.find(({ role }) => role === "button")?.found, [
    { url: `${site.origin}/`, where: "style attribute of button", property: "background-color", via: "--brand" },
  ]);
  assert.deepEqual(colors.find(({ value }) => value === "#f1f5f9")?.found, [
    { url: `${site.origin}/styles/site.css`, where: "body > header", property: "background" },
  ]);
});

test("a colour given many times is listed once, with its count and the first five places", async (t) => {
  const site = await serveSite(t, "repeated-colors");
  const { colors } = await brandOf(`${site.origin}/`);
  // Two rules set the custom property, which the styles use twice.
  assert.deepEqual(roles(colors), ["custom-property #c2410c 2", "button #c2410c 7", "link #c2410c 2"]);
  const [property, button] = colors.map(({ found }) => found.map(({ where }) => where));
  assert.deepEqual(property, [":root", ".sale"]);
  assert.deepEqual(button, [".btn-1", ".btn-2", ".btn-3", ".btn-4", ".btn-5"]);
});

test("a colour is read in any of the ways CSS writes one, and left out when it isn't opaque", async (t) => {
  const site = await serveSite(t, "color-notations");
  const { colors } = await brandOf(`${site.origin}/`);
  const read = colors.flatMap(({ value, found }) => found.map(({ where }) => [where, value]));
  assert.deepEqual(Object.fromEntries(read.sort()), {
    ".btn-hex-3": "#0099ff",
    ".btn-hex-4": "#0099ff",
    ".btn-hex-6": "#0099ff",
    ".btn-hex-8": "#0099ff",
    ".btn-hsl-commas": "#008000",
    ".btn-hsl-degrees": "#663399",
    ".btn-hsl-gradians": "#00ffff",
    ".btn-hsl-radians": "#00ffff",
    ".btn-hsl-turns": "#00ffff",
    ".btn-hwb": "#993333",
    ".btn-name": "#663399",
    ".btn-oklab": "#008000",
    ".btn-oklch": "#008000",
    ".btn-rgb-commas": "#2e8b57",
    ".btn-rgb-percentages": "#ff0033",
    ".btn-rgb-spaces": "#2e8b57",
  });
});

test("the fonts of the text and the headings are listed, with no source when the site loads none", async (t) => {
  const site = await serveSite(t, "corporate");
  const { fonts } = await brandOf(`${site.origin}/`);
  const css = `${site.origin}/css/main.css`;
  assert.deepEqual(fonts, [
    {
      use: "text",
      family: "Helvetica Neue",
      stack: ["Helvetica Neue", "Arial", "sans-serif"],
      count: 1,
      found: [{ url: css, where: "body", property: "font-family", via: "--font-body" }],
      sources: [],
    },
    {
      use: "headings",
      family: "Georgia",
      stack: ["Georgia", "Times New Roman", "serif"],
      count: 3,
      found: ["h1", "h2", "h3"].map((where) => ({ url: css, where, property: "font-family" })),
      sources: [],
    },
  ]);
});

test("a font from a font service is known by the address of the service's stylesheet, which isn't read", async (t) => {
  const site = await serveSite(t, "open-font");
  const { fonts } = await brandOf(`${site.origin}/`);
  const css = `${site.origin}/assets/inkpellow.css`;
  const service = {
    kind: "stylesheet",
    url: "https://fonts.example/css2?family=Inter:wght@400;600;700&family=Merriweather:ital,wght@0,700;1,700&display=swap",
  };
  assert.deepEqual(fonts, [
    {
      use: "text",
      family: "Inter",
      stack: ["Inter", "system-ui", "sans-serif"],
      count: 1,
      found: [{ url: css, where: "body", property: "font", via: "--ink-font" }],
      sources: [service],
    },
    {
      use: "headings",
      family: "Merriweather",
      stack: ["Merriweather", "Georgia", "serif"],
      count: 2,
      found: ["h1", "h2"].map((where) => ({ url: css, where, property: "font-family" })),
      sources: [service],
    },
  ]);
});

test("a font the site serves itself comes with the files its @font-face rules load, which aren't read", async (t) => {
  const site = await serveSite(t, "own-font");
  const { fonts } = await brandOf(`${site.origin}/`);
  const css = `${site.origin}/static/css`;
  const file = (name: string, weight: string) => ({
    kind: "font-face",
    url: `${site.origin}/static/fonts/${name}`,
    declaredIn: `${css}/fonts.css`,
    weight,
    style: "normal",
  });
  const [text, headings, ...others] = fonts;
  assert.deepEqual(text, {
    use: "text",
    family: "Brackwell",
    stack: ["Brackwell", "Helvetica Neue", "Arial", "sans-serif"],
    count: 1,
    found: [{ url: `${css}/dapplewick.min.css`, where: "body", property: "font-family" }],
    sources: [
      file("Brackwell-Regular.woff2", "400"),
      file("Brackwell-Regular.woff", "400"),
      file("Brackwell-Semibold.woff2", "600"),
    ],
  });
  // The headings' font comes from a host which wasn't given.
  assert.equal(headings.family, "osmantine-display");
  assert.equal(headings.count, 3);
  assert.deepEqual(headings.sources, []);
  assert.deepEqual(others, []);
  assert.deepEqual(
    site.requests,
    ["/", "/static/css/dapplewick.min.css", "/static/css/fonts.css"].map((path) => site.origin + path),
  );
});

test("the corner radii of buttons and cards are listed, each of them one length", async (t) => {
  const site = await serveSite(t, "corporate");
  const { radii } = await brandOf(`${site.origin}/`);
  const css = `${site.origin}/css/main.css`;
  // The header of a card is a part of one, and rounds two corners alone.
  assert.deepEqual(radii, [
    {
      use: "buttons",
      value: "6px",
      count: 1,
      found: [{ url: css, where: ".btn", property: "border-radius", via: "--radius" }],
    },
    { use: "cards", value: "12px", count: 1, found: [{ url: css, where: ".card", property: "border-radius" }] },
  ]);
});

test("what the page links on another host is listed as skipped, and not asked for", async (t) => {
  const site = await serveSite(t, "other-host");
  const brand = await brandOf(`${site.origin}/`);
  const skipped = `host ${new URL(site.otherOrigin).host} not given`;
  assert.deepEqual(brand.manifest, { url: `${site.otherOrigin}/cdn/site.webmanifest`, skipped });
  assert.deepEqual(brand.stylesheets, [{ url: `${site.otherOrigin}/cdn/glimmerquay.css`, skipped }]);
  assert.deepEqual(brand.colors, []);
  assert.deepEqual(site.requests, [`${site.origin}/`]);
});

for (const [given, hostOf] of [
  ["with its port", (origin: string) => new URL(origin).host],
  ["by its name alone, for every port", (origin: string) => new URL(origin).hostname],
] as const) {
  test(`a host given with --host is read, ${given}`, async (t) => {
    const site = await serveSite(t, "other-host");
    const brand = await brandOf(`${site.origin}/`, "--host", "cdn.example", "--host", hostOf(site.otherOrigin));
    assert.deepEqual(brand.manifest, { url: `${site.otherOrigin}/cdn/site.webmanifest`, status: 200 });
    assert.deepEqual(brand.stylesheets, [{ url: `${site.otherOrigin}/cdn/glimmerquay.css`, status: 200 }]);
    assert.deepEqual(roles(brand.colors), ["theme-color #1f3a93 1", "link #00857c 1", "header #1f3a93 1"]);
  });
}

test("the host the page redirects to counts as its own, and one a stylesheet redirects to doesn't", async (t) => {
  const moved = await serveSite(t, "corporate", { redirects: { "/": "{{other-origin}}/index.html" } });
  const page = await brandOf(`${moved.origin}/`);
  assert.equal(page.url, `${moved.origin}/`);
  assert.equal(page.page.url, `${moved.otherOrigin}/index.html`);
  assert.deepEqual(page.stylesheets, [{ url: `${moved.otherOrigin}/css/main.css`, status: 200 }]);

  const site = await serveSite(t, "corporate", { redirects: { "/css/main.css": "{{other-origin}}/css/moved.css" } });
  const { stylesheets } = await brandOf(`${site.origin}/`);
  assert.deepEqual(stylesheets, [
    { url: `${site.origin}/css/main.css`, skipped: `host ${new URL(site.otherOrigin).host} not given` },
  ]);
  assert.ok(
    site.requests.every((url) => url.startsWith(site.origin)),
    site.requests.join(" "),
  );
});

test("a stylesheet or a manifest which can't be read is listed with the reason, and the rest is still read", async (t) => {
  const site = await serveSite(t, "two-modes", { statuses: { "/styles/site.css": 503 } });
  const failed = await brandOf(`${site.origin}/`);
  assert.deepEqual(failed.stylesheets, [{ url: `${site.origin}/styles/site.css`, status: 503 }]);
  assert.equal(failed.manifest, null);
  assert.deepEqual(roles(failed.colors), ["theme-color #1d4ed8 2", "header #e0e7ff 1"]);

  const looping = await serveSite(t, "corporate", { redirects: { "/site.webmanifest": "/site.webmanifest" } });
  const { manifest } = await brandOf(`${looping.origin}/`);
  assert.deepEqual(manifest, { url: `${looping.origin}/site.webmanifest`, error: "more than 5 redirects" });
});

test("a page answered with an error is refused, with its status, and nothing more is read", async (t) => {
  const site = await serveSite(t, "bot-wall", { statuses: { "/": 403 } });
  const url = `${site.origin}/`;
  assert.deepEqual(await brandOf(url), {
    url,
    page: { url, status: 403 },
    refusal: { kind: "refused", reason: "the page answered HTTP 403" },
    colors: [],
    fonts: [],
    radii: [],
    manifest: null,
    stylesheets: [],
  });
  assert.deepEqual(site.requests, [url]);
});

test("a page which isn't HTML is refused, with its type", async (t) => {
  const site = await serveSite(t, "corporate");
  const { page, refusal } = await brandOf(`${site.origin}/css/main.css`);
  assert.equal(page.status, 200);
  assert.deepEqual(refusal, { kind: "refused", reason: "the page is text/css; charset=utf-8, not HTML" });
});

test("a page which can't be reached is refused, with the reason", async (t) => {
  const site = await serveSite(t, "bot-wall");
  await site.stop();
  const { page, refusal } = await brandOf(`${site.origin}/`);
  assert.deepEqual(page, { url: `${site.origin}/` });
  assert.equal(refusal?.kind, "refused");
  assert.match(refusal.reason, /ECONNREFUSED/);
});

test("a page whose text a script draws is thin, and what was found is listed all the same", async (t) => {
  const site = await serveSite(t, "rendered-in-browser");
  const { page, refusal, colors } = await brandOf(`${site.origin}/`);
  assert.deepEqual(page, { url: `${site.origin}/`, status: 200, textLength: 0 });
  assert.equal(refusal?.kind, "thin");
  assert.match(refusal.reason, /holds 0 characters of text/);
  assert.deepEqual(roles(colors), ["button #6d28d9 1"]);
});

test("a page whose styles show no colour of a brand is thin, until the host they are on is given", async (t) => {
  const site = await serveSite(t, "other-host");
  const alone = await brandOf(`${site.origin}/`);
  assert.equal(alone.refusal?.kind, "thin");
  assert.match(alone.refusal.reason, /no colour/);
  assert.doesNotMatch(alone.refusal.reason, /characters of text/);
  const given = await brandOf(`${site.origin}/`, "--host", new URL(site.otherOrigin).host);
  assert.equal(given.refusal, null);
});

test("the text which a server renders into web components counts, since a web browser shows it", async (t) => {
  const site = await serveSite(t, "web-components");
  const { page, refusal } = await brandOf(`${site.origin}/`);
  assert.equal(refusal, null);
  assert.ok(page.textLength! >= 200 && page.textLength! < 300, `${page.textLength}`);
});

for (const [misuse, args] of [
  ["no address", []],
  ["two addresses", ["https://one.example/", "https://two.example/"]],
  ["an address without its http or https", ["www.example.com"]],
  ["an address of a file", ["file:///etc/hosts"]],
  ["a host which is an address", ["https://www.example.com/", "--host", "https://cdn.example.com/"]],
] as const) {
  test(`${misuse} is misuse`, async () => {
    const run = await themeTuner("brand", ...args);
    assert.equal(run.code, 2);
    assert.equal(run.stdout, "");
    assert.match(run.stderr, /^Usage: theme-tuner\.ts brand /m);
  });
}
