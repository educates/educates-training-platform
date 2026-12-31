// The packages the workshop gateway installs, which the tuner's own page and
// the bundles of its scripts are made with, and which the dashboard loads.

import { access } from "node:fs/promises";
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
  name: "the workshop gateway's packages",
  get: `run "npm ci --ignore-scripts" in ${gateway} of the checkout`,
  isThere: (checkout) =>
    Promise.all(packages.map((name) => access(join(checkout, gateway, "node_modules", name, "package.json")))).then(
      () => true,
      () => false,
    ),
};
