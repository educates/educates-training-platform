// The files the tuner's server gives out: those of the Theme, and those of the
// checkout which the pages of Educates load.

import { readFile, realpath, stat } from "node:fs/promises";
import { extname, join } from "node:path";

// The content of a file below `directory`, at a path whose parts are separated
// by "/", or undefined when there is none. What stands outside the directory
// isn't there, and neither is a symbolic link below it, wherever it leads.
export async function readFileBelow(directory: string, path: string): Promise<Buffer | undefined> {
  const parts = path.split("/");
  if (parts.some((part) => part === "" || part === "." || part === ".." || /[\0\\]/.test(part))) return undefined;
  const root = await realpath(directory).catch(() => undefined);
  if (root === undefined) return undefined;
  const file = join(root, ...parts);
  if ((await realpath(file).catch(() => undefined)) !== file) return undefined;
  return (await stat(file)).isFile() ? readFile(file) : undefined;
}

// A file of the Theme in `directory`. A Secret made from it has no directories,
// so there is none below one.
export async function readThemeFile(directory: string, name: string): Promise<Buffer | undefined> {
  return name.includes("/") ? undefined : readFileBelow(directory, name);
}

const contentTypes: Record<string, string> = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
};

export function contentTypeOf(name: string): string {
  return contentTypes[extname(name).toLowerCase()] ?? "application/octet-stream";
}
