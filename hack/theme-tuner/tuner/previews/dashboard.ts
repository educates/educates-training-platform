// The preview of the workshop dashboard: the workshop gateway's own template,
// rendered with stand-in data, and its own styles and libraries.

import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { gateway } from "../../lib/checkout.ts";
import type { Mode } from "../../lib/color-modes.ts";
import { readThemeFile } from "../files.ts";
import type { Preview, Sources } from "../previews.ts";
import { colorModeScript, session } from "./session.ts";

export const dashboard: Preview = {
  name: "dashboard",
  page: "dashboard",
  tools: [],
  views: [{ label: "Workshop dashboard", path: "", width: 1440, height: 820 }],
  parts: async (sources) => [
    { id: "menu", label: "Menu" },
    ...((await themeHtml(sources, "workshop-started.html")) === ""
      ? []
      : [{ id: "started-workshop-dialog", label: "Workshop Started dialog", group: "dialog" }]),
    { id: "terminate-session-dialog", label: "Terminate Session dialog", group: "dialog" },
    { id: "finished-workshop-dialog", label: "Finish Workshop dialog", group: "dialog" },
    { id: "startup-cover-panel", label: "Startup cover" },
  ],
  // As the gateway's assets.ts serves them.
  files: {
    "/static/images/": `${gateway}/src/frontend/images`,
    "/static/styles/": `${gateway}/src/frontend/styles`,
    "/static/webfonts/": `${gateway}/webfonts/SourceCodePro`,
    "/static/xterm/css/": `${gateway}/node_modules/@xterm/xterm/css`,
    "/static/bootstrap/css/": `${gateway}/node_modules/bootstrap/dist/css`,
    "/static/fontawesome/": `${gateway}/node_modules/@fortawesome/fontawesome-free`,
  },
  scripts: {
    ...colorModeScript,
    // The gateway's own bundle would open a session's websockets.
    "/static/scripts/educates-bundle.min.js": fileURLToPath(new URL("dashboard-page.ts", import.meta.url)),
  },
  serve: async (path, mode, sources) =>
    path === "" ? { type: "text/html; charset=utf-8", body: await render(mode, sources) } : undefined,
};

// The gateway's configuration, as far as the template reads it, for a workshop
// with instructions, two terminals and two more tabs.
const config = {
  enable_workshop: true,
  enable_terminal: true,
  enable_console: true,
  enable_slides: true,
  enable_countdown: true,
  workshop_url: "",
  workshop_layout: "default",
  terminal_layout: "split",
  console_url: "about:blank",
  slides_dir: "/opt/workshop/slides",
  dashboards: [
    { id: "editor", name: "Editor", url: "about:blank" },
    { id: "console", name: "Console", url: "about:blank" },
  ],
  dashboard_tabs: "",
  ...session,
};

// The address in the template which leads to the instructions, once a session
// has them ready.
const instructions = 'src="/workshop/.redirect-when-workshop-is-ready"';

async function render(mode: Mode, sources: Sources): Promise<string> {
  const directory = join(sources.checkout, gateway);
  const pug = createRequire(join(directory, "package.json"))("pug");
  // What the gateway's dashboard.ts gives the template.
  const html: string = pug.renderFile(join(directory, "src/backend/views/dashboard-page.pug"), {
    config,
    endpoint_id: "theme-tuner",
    session_owner: "",
    user_context: "",
    workshop_ready: true,
    workshop_status: "",
    time_started: "",
    page_hits: 1,
    workshop_head_html: await themeHtml(sources, "workshop-dashboard.html"),
    workshop_started_html: await themeHtml(sources, "workshop-started.html"),
    workshop_finished_html: await themeHtml(sources, "workshop-finished.html"),
  });
  if (!html.includes(instructions)) throw new Error(`the dashboard's template no longer has ${instructions}`);
  return html.replace(instructions, `src="${instructionsAddress(mode, sources)}"`);
}

// Where the preview of the instructions has its page, or a blank one while that
// preview isn't open.
function instructionsAddress(mode: Mode, { previews }: Sources): string {
  const preview = previews.find(({ page }) => page === "instructions");
  return preview ? `/preview/${mode}/${preview.name}/${preview.views[0].path}` : "about:blank";
}

// An HTML file of the Theme, or "" when it has none, as the gateway reads it.
async function themeHtml({ theme }: Sources, name: string): Promise<string> {
  return (await readThemeFile(theme, name))?.toString("utf8") ?? "";
}
