// The preview of the training portal: its own templates, rendered with stand-in
// data, and its own styles and scripts.

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { readThemeFile } from "../files.ts";
import type { Preview, Sources } from "../previews.ts";
import { runs } from "./commands.ts";
import { renderedPages } from "./portal-render.ts";

const portalDirectory = "training-portal";
const project = `${portalDirectory}/src/project`;

// The address the portal has each page at, by its path in the preview.
const addresses: Record<string, string> = {
  "catalogue/": "/workshops/catalog/",
  "login/": "/accounts/login/",
  "registration/": "/accounts/register/",
  "finished/": "/workshops/finished/",
  "session/": "/workshops/session/theme-tuner-w01-s001/",
};

// The template of each page which shows a notice, for a notification in its
// address, by the path of the page.
const noticeTemplates: Record<string, string> = {
  "catalogue/": `${project}/apps/workshops/templates/workshops/catalog.html`,
  "finished/": `${project}/apps/workshops/templates/workshops/finished.html`,
};

const own = (name: string) => fileURLToPath(new URL(name, import.meta.url));
const pageScript = "/tuner/portal-page.js";

export const portal: Preview = {
  name: "portal",
  page: "portal",
  tools: [
    {
      name: "uv",
      get: 'run "brew install uv", or see https://docs.astral.sh/uv/getting-started/installation/',
      isThere: () => runs("uv", "--version"),
    },
  ],
  views: [
    { label: "Portal catalogue", path: "catalogue/", width: 1440, height: 600 },
    { label: "Portal login", path: "login/", width: 1440, height: 600 },
    { label: "Portal registration", path: "registration/", width: 1440, height: 900 },
    { label: "Portal finished page", path: "finished/", width: 1440, height: 480 },
    { label: "Session cover", path: "session/", width: 1440, height: 600 },
  ],
  parts: async ({ checkout }) =>
    (await noticesOf(checkout)).map(({ path, page, notification }) => {
      const words = notification.replaceAll("-", " ");
      const label = `${words.charAt(0).toUpperCase()}${words.slice(1)} notice`;
      return { id: path, label, group: page, view: page };
    }),
  // As the portal's collected static files have them.
  files: {
    "/static/images/": `${project}/static/images`,
    "/static/scripts/": `${project}/static/scripts`,
    "/static/styles/": `${project}/static/styles`,
    "/static/workshops/": `${project}/apps/workshops/static/workshops`,
  },
  scripts: {
    [pageScript]: own("portal-page.ts"),
    "/static/workshops/scripts/session.js": own("portal-cover.ts"),
  },
  serve: async (path, _mode, sources) => {
    const pages = { ...addresses };
    for (const { path, page, notification } of await noticesOf(sources.checkout)) {
      pages[path] = `${addresses[page]}?notification=${notification}`;
    }
    if (!Object.hasOwn(pages, path)) return undefined;
    const rendered = await render(sources, Object.values(pages)).then(
      (rendered) => rendered[pages[path]],
      (error) => ({ problem: `The training portal's pages couldn't be rendered. ${error.message}` }),
    );
    if ("problem" in rendered) return { status: 500, type: "text/plain; charset=utf-8", body: rendered.problem };
    // The field the portal gives the focus would scroll the tuner's page to it.
    const page = rendered.page.replace(/(<input\b[^>]*) autofocus\b/g, "$1");
    const script = `<script src="${pageScript}" defer></script>`;
    return { type: "text/html; charset=utf-8", body: page.replace("<head>", `<head>${script}`) };
  },
};

interface Notice {
  // The path in the preview of the page with the notice on it.
  path: string;
  // The path of the page it is a notice of.
  page: string;
  // What the address of the page says for the notice to show.
  notification: string;
}

// The notices of the pages, read from their templates.
async function noticesOf(checkout: string): Promise<Notice[]> {
  const notices = Object.entries(noticeTemplates).map(async ([page, template]) => {
    const text = await readFile(join(checkout, template), "utf8");
    const notifications = [...text.matchAll(/\bnotification == "([\w-]+)"/g)].map(([, notification]) => notification);
    return notifications.map((notification) => ({ path: `${page}${notification}/`, page, notification }));
  });
  return (await Promise.all(notices)).flat();
}

async function render({ checkout, theme }: Sources, addresses: string[]) {
  const html = (await readThemeFile(theme, "training-portal.html"))?.toString("utf8") ?? "";
  return renderedPages(join(checkout, portalDirectory), html, addresses);
}
