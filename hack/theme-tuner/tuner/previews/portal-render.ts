// Renders the pages of the training portal, by running the script beside this
// one through uv, with the packages the portal's lock file pins.

import { execFile } from "node:child_process";
import { readdir, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("portal-render.py", import.meta.url));

// The packages the script and the portal's settings and templates need.
const packages = ["django", "django-registration", "django-crispy-forms", "crispy-bootstrap5", "django-csp"];

// The files of the portal which say the versions to use.
const lockFile = "uv.lock";
const pythonVersion = ".python-version";

// A page, or the problem which leaves it without one.
export type Rendered = { page: string } | { problem: string };

// What was rendered last, and what from.
let last: { from: string; pages: Promise<Record<string, Rendered>> } | undefined;

// The pages at the given addresses of the portal whose sources are in the
// directory `portal`, by their addresses, wearing the HTML of a Theme. A web
// browser asks for each of them in both modes at much the same moment, so they
// are rendered together, and again only once something they are made from has
// changed.
export async function renderedPages(
  portal: string,
  html: string,
  addresses: string[],
): Promise<Record<string, Rendered>> {
  const from = JSON.stringify([portal, html, addresses, await sourcesOf(portal)]);
  if (last?.from !== from) {
    const pages = render(portal, html, addresses);
    last = { from, pages };
    // What failed, such as getting the packages, is tried again when asked for.
    pages.catch(() => {
      if (last?.pages === pages) last = undefined;
    });
  }
  return last.pages;
}

// The content of the files of the portal which its pages are rendered from.
async function sourcesOf(portal: string): Promise<string[]> {
  const project = await readdir(join(portal, "src/project"), { recursive: true });
  const files = project.filter((name) => /\.(?:html|py)$/.test(name)).map((name) => join("src/project", name));
  return Promise.all([lockFile, pythonVersion, ...files.sort()].map((name) => readFile(join(portal, name), "utf8")));
}

async function render(portal: string, html: string, addresses: string[]): Promise<Record<string, Rendered>> {
  const [lock, python] = await Promise.all(
    [lockFile, pythonVersion].map((name) => readFile(join(portal, name), "utf8")),
  );
  const requirements = pinned(lock, packages).flatMap((requirement) => ["--with", requirement]);
  // Python takes nothing from its environment, and writes no bytecode beside
  // the portal's sources. uv would take a project from the current directory.
  const args = ["--no-project", "--isolated", "--python", python.trim(), ...requirements, "python", "-I", "-B", script];
  return JSON.parse(await outputOf("uv", ["run", "--quiet", ...args], JSON.stringify({ portal, html, addresses })));
}

// The packages named, with those they need in turn, as uv is asked for them, at
// the versions a lock file of its pins.
function pinned(lock: string, names: string[]): string[] {
  const entries = lock.split(/^\[\[package\]\]$/m).slice(1);
  const locked = new Map(entries.map((entry) => [/^name = "(.+)"$/m.exec(entry)?.[1], entry]));
  const markers = new Map(names.map((name) => [name, ""]));
  const requirements: string[] = [];
  // A map also visits what is added to it on the way.
  for (const [name, marker] of markers) {
    const entry = locked.get(name);
    const version = /^version = "(.+)"$/m.exec(entry ?? "")?.[1];
    if (!entry || !version) throw new Error(`the training portal's uv.lock pins no ${name}`);
    requirements.push(`${name}==${version}${marker}`);
    const needed = /^dependencies = \[([^]*?)^\]$/m.exec(entry)?.[1] ?? "";
    for (const [, name, marker] of needed.matchAll(/\{ name = "([^"]+)"(?:.*? marker = "([^"]+)")?/g)) {
      if (!markers.has(name)) markers.set(name, marker ? ` ; ${marker}` : "");
    }
  }
  return requirements;
}

function outputOf(command: string, args: string[], input: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = execFile(command, args, { cwd: tmpdir(), maxBuffer: 2 ** 26 }, (error, stdout, stderr) => {
      if (error) reject(new Error(`${command} failed:\n\n${stderr || error.message}`));
      else resolve(stdout);
    });
    child.stdin!.on("error", () => {}).end(input);
  });
}
