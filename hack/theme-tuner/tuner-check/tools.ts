// What the check of the tuner needs beyond the tuner itself: Chrome, and the
// package that drives it, which the session acceptance harness installs.

import { access, constants } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import type { PuppeteerNode } from "puppeteer-core";
import type { Tool } from "../tuner/previews.ts";

const harness = "hack/harnesses/session-acceptance";

export const puppeteer: Tool = {
  name: "Puppeteer",
  get: `run "npm ci" in ${harness} of the checkout`,
  isThere: (checkout) => isThere(join(checkout, harness, "node_modules/puppeteer-core/package.json")),
};

export function loadPuppeteer(checkout: string): PuppeteerNode {
  return createRequire(join(checkout, harness, "package.json"))("puppeteer-core").default;
}

export function chromeAt(path: string): Tool {
  return {
    name: `Google Chrome at ${path}`,
    get: "install it from https://www.google.com/chrome/, or give the path of yours with --chrome",
    isThere: () => isThere(path, constants.X_OK),
  };
}

// Where the harness looks for Chrome too.
export function defaultChrome(): string {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
  if (process.platform === "darwin") return "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
  return "/usr/bin/google-chrome";
}

const isThere = (path: string, mode?: number) =>
  access(path, mode).then(
    () => true,
    () => false,
  );
