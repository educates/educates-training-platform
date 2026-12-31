// What the tuner adds to a page of the product to preview it.

import type { Mode } from "../lib/color-modes.ts";
import type { Preview } from "./previews.ts";

// The address of the script which every previewed page has.
export const frameScript = "/tuner/frame.js";

// A page of a preview, in the given mode from its first paint, with the script which holds
// it there and ties it to the tuner. The script comes first, so that it is
// there before anything of the page's own runs.
export function previewedPage(html: string, { name, page }: Preview, mode: Mode): string {
  const start = /<html\b([^>]*)>\s*<head\b[^>]*>/i.exec(html);
  if (!start) throw new Error("the page has no <html> and <head> to add the tuner's script to");
  const root = start[0].replace(/\sdata-bs-theme=(?:"[^"]*"|'[^']*'|[^\s>]+)/i, "");
  const held = root.replace(/^<html\b/i, `<html data-bs-theme="${mode}"`);
  const script = `<script src="${frameScript}" data-preview="${name}" data-page="${page}"></script>`;
  return html.slice(0, start.index) + held + script + html.slice(start.index + start[0].length);
}
