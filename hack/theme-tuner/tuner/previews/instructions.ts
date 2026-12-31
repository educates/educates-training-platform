// The preview of the workshop instructions: a page with everything a Theme
// colours and the pages of a workshop which tests the instructions' styling,
// rendered as a workshop session renders its own, by Hugo with Educates' own
// theme for it.

import { execFile } from "node:child_process";
import { cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { ownCheckout } from "../../lib/checkout.ts";
import type { Mode } from "../../lib/color-modes.ts";
import { readThemeFile } from "../files.ts";
import type { Preview, Sources } from "../previews.ts";
import { runs } from "./commands.ts";
import { colorModeScript, session } from "./session.ts";

// What a workshop session renders its instructions with.
const renderer = "workshop-images/base-environment/opt/eduk8s/etc";

// The workshop whose pages follow the tour. It is the tuner's content, as the
// tour is, and not a page of Educates, so it is this checkout's.
const workshop = join(ownCheckout, "hack/harnesses/session-acceptance/fixtures/dashboard-styling/files/workshop");

const tour = "00-tour";

// Where the script of the previewed pages is.
const ownScript = "/tuner/instructions.js";

export const instructions: Preview = {
  name: "instructions",
  page: "instructions",
  tools: [
    {
      name: "Hugo",
      get: 'run "brew install hugo", or see https://gohugo.io/installation/',
      isThere: () => runs("hugo", "version"),
    },
    {
      name: "ytt",
      get: 'run "brew install ytt", or see https://carvel.dev/ytt/docs/latest/install/',
      isThere: () => runs("ytt", "version"),
    },
  ],
  views: [{ label: "Workshop instructions", path: `${tour}/`, width: 1000, height: 1100 }],
  parts: async () => [
    { id: "table-of-contents", label: "Table of contents" },
    { id: "page-title", label: "Page's title in the bar" },
  ],
  // The files of the Hugo theme, which a session's render copies here.
  files: { "/workshop/content/static/": `${renderer}/themes/educates/static/static` },
  scripts: { ...colorModeScript, [ownScript]: fileURLToPath(new URL("instructions-page.ts", import.meta.url)) },
  serve: async (path, mode, sources) => {
    const pages = await rendered(sources);
    // The pages link to one another without the "/" at the end.
    const page = pages.get(path) ?? pages.get(`${path}/`);
    return page === undefined ? undefined : { type: "text/html; charset=utf-8", body: served(page, mode) };
  },
};

// One render does for both modes, so the addresses of its pages have this in
// place of the mode.
const eitherMode = "either-mode";

// A page as it is served, in a mode and with the tuner's script after its own.
function served(page: string, mode: Mode): string {
  const end = page.lastIndexOf("</body>");
  if (end === -1) throw new Error("the page has no </body> to add the script of the preview before");
  const withScript = `${page.slice(0, end)}<script src="${ownScript}"></script>${page.slice(end)}`;
  return withScript.replaceAll(eitherMode, mode);
}

// The pages of a render, each by its path in the preview.
type Pages = Map<string, string>;

// The render which is under way, with the Theme's HTML it has.
let underWay: { html: string; pages: Promise<Pages> } | undefined;

// The pages as the Theme and the checkout have them now. Both modes are asked
// for at the same moment, alone and in the dashboard, and share one render.
async function rendered({ checkout, theme }: Sources): Promise<Pages> {
  const html = (await readThemeFile(theme, "workshop-instructions.html"))?.toString("utf8") ?? "";
  if (underWay?.html === html) return underWay.pages;
  const render = { html, pages: renderPages(checkout, html) };
  const end = () => {
    if (underWay === render) underWay = undefined;
  };
  render.pages.then(end, end);
  underWay = render;
  return render.pages;
}

const run = promisify(execFile);

async function renderPages(checkout: string, html: string): Promise<Pages> {
  const site = await mkdtemp(join(tmpdir(), "theme-tuner-instructions-"));
  const at = (...path: string[]) => join(site, ...path);
  try {
    await cp(join(workshop, "content"), at("content"), { recursive: true });
    await cp(fileURLToPath(new URL("instructions-tour.md", import.meta.url)), at("content", `${tour}.md`));
    await mkdir(at("theme"));
    await writeFile(at("theme", "workshop-instructions.html"), html);
    await writeFile(at("workshop-variables.json"), JSON.stringify({ workshop_title: "Theme Tour", ...session }));
    await writeFile(at("workshop-configuration.yaml"), JSON.stringify(await configuration()));
    // As a session's rebuild-content does.
    const { stdout: hugoConfiguration } = await run("ytt", [
      `--file=${join(checkout, renderer, "templates/hugo-configuration.yaml")}`,
      `--data-value=theme_dir=${at("theme")}`,
      `--file=${at("workshop-variables.json")}`,
      "--file-mark=workshop-variables.json:type=data",
      `--file=${at("workshop-configuration.yaml")}`,
      "--file-mark=workshop-configuration.yaml:type=data",
    ]);
    await writeFile(at("hugo-configuration.yaml"), hugoConfiguration);
    await run("hugo", [
      "--ignoreCache",
      "--minify",
      `--cacheDir=${at("cache")}`,
      `--config=${at("hugo-configuration.yaml")}`,
      `--themesDir=${join(checkout, renderer, "themes")}`,
      "--theme=educates",
      `--baseURL=http://127.0.0.1/preview/${eitherMode}/instructions/`,
      `--source=${site}`,
      `--destination=${at("public")}`,
    ]);
    return await readPages(at("public"));
  } finally {
    await rm(site, { recursive: true, force: true });
  }
}

// The workshop's own configuration, whose pathway gives its pages and their
// order, with the tour first.
async function configuration() {
  const { stdout } = await run("ytt", [`--file=${join(workshop, "config.yaml")}`, "--output=json"]);
  const { pathways, ...rest } = JSON.parse(stdout);
  const { [pathways.default]: pathway } = pathways.paths;
  pathway.steps.unshift(tour);
  return { ...rest, pathways };
}

async function readPages(directory: string): Promise<Pages> {
  const files = await readdir(directory, { recursive: true });
  // Hugo copies the files of the Theme too, below static/.
  const pages = files.filter((file) => file.endsWith(".html") && !file.startsWith("static/"));
  return new Map(
    await Promise.all(
      pages.map(
        async (file) =>
          [file.replace(/(^|\/)index\.html$/, "$1"), await readFile(join(directory, file), "utf8")] as const,
      ),
    ),
  );
}
