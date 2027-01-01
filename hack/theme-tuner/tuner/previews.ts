// The previews the tuner shows. Each is a module of its own in previews/, which
// knows one kind of page of Educates, and has its place in the list below.

import type { Mode } from "../lib/color-modes.ts";
import type { PageKind } from "../lib/components.ts";
import { gatewayPackages } from "./gateway-packages.ts";
import { dashboard } from "./previews/dashboard.ts";
import { instructions } from "./previews/instructions.ts";
import { portal } from "./previews/portal.ts";
import type { Answer } from "./server.ts";

// Every preview there is, in the order the tuner shows them.
export const previews: Preview[] = [dashboard, instructions, portal];

// What the previews are made from.
export interface Sources {
  // The directory of the checkout the pages come from.
  checkout: string;
  // What is edited: a Theme, or the defaults of the checkout itself.
  opened: "theme" | "defaults";
  // The directory of the Theme they wear: the one which is edited, or Educates'
  // default Theme, which is part of the defaults.
  theme: string;
  // The ones which are open.
  previews: Preview[];
}

export interface Preview {
  // Its name, for --preview and in the addresses of its pages.
  name: string;
  // The kind of page it shows, which tells the components that are on it and
  // the stylesheet of the Theme it loads.
  page: PageKind;
  // What it needs beyond a clone of Educates and what the tuner itself needs,
  // which is Node.js and the workshop gateway's packages.
  tools: Tool[];
  // The pages it offers.
  views: View[];
  // What its pages can show on request.
  parts(sources: Sources): Promise<Part[]>;
  // The directories whose files its pages load, by the address, ending in "/",
  // which the product serves each at. They are paths in the checkout.
  files: Record<string, string>;
  // The scripts to bundle for its pages, by the address each is served at.
  // They are paths in the checkout, or the tuner's own, which are absolute.
  scripts: Record<string, string>;
  // Answers for the page at `path`, or for a file beside it, as the product
  // shows it with the Theme in the given mode. The server adds to a page what
  // holds it in that mode, and what ties it to the tuner.
  serve(path: string, mode: Mode, sources: Sources): Promise<Answer | undefined>;
}

export interface Tool {
  name: string;
  // How to get it, to follow "to get it, ".
  get: string;
  isThere(checkout: string): Promise<boolean>;
}

export interface View {
  label: string;
  // Its path in the preview, "" or ending in "/". The page is served at
  // /preview/<mode>/<name of the preview>/<path>.
  path: string;
  // The size of the browser window it is shown in, in pixels.
  width: number;
  height: number;
}

// Something of a page which is usually hidden, such as a menu. The page's
// script shows it while it is among the parts the tuner asks for.
export interface Part {
  id: string;
  label: string;
  // Only one of the parts of a group shows at a time.
  group?: string;
  // The path of the view it is of, when it isn't of all of them.
  view?: string;
}

// Refuses to go on while a tool of the tuner's own, of these previews or of the
// `others` is missing, naming each one.
export async function requireTools(checkout: string, previews: Preview[], others: Tool[] = []): Promise<void> {
  const needed = [...others, gatewayPackages, ...previews.flatMap((preview) => preview.tools)];
  const tools = new Map(needed.map((tool) => [tool.name, tool]));
  const missing: Tool[] = [];
  for (const tool of tools.values()) if (!(await tool.isThere(checkout))) missing.push(tool);
  if (missing.length === 0) return;
  const lines = missing.map(({ name, get }) => `  ${name}: to get it, ${get}`);
  throw new Error(`nothing was started, since this is missing:\n${lines.join("\n")}`);
}
