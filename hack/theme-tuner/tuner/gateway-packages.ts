// The packages the workshop gateway installs, which the tuner's own page and
// the bundles of its scripts are made with, and which the dashboard loads.

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { gateway } from "../lib/checkout.ts";
import type { Tool } from "./previews.ts";

// What the tuner uses of the packages the gateway installs.
const packages = [
  "@fortawesome/fontawesome-free",
  "@xterm/addon-fit",
  "@xterm/xterm",
  "bootstrap",
  "esbuild",
  "pug",
  "split.js",
];

export const gatewayPackages: Tool = {
  name: "the workshop gateway's packages, at the versions of its lock file",
  get: `run "npm ci --ignore-scripts" in ${gateway} of the checkout`,
  isThere: async (checkout) => {
    const read = async (path: string) => JSON.parse(await readFile(join(checkout, gateway, path), "utf8"));
    try {
      const { packages: locked } = await read("package-lock.json");
      const installed = await Promise.all(packages.map((name) => read(`node_modules/${name}/package.json`)));
      return installed.every(({ version }, index) => version === locked[`node_modules/${packages[index]}`]?.version);
    } catch {
      return false;
    }
  },
};
