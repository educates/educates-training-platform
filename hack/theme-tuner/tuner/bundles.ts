// Bundles the scripts of the tuner's pages, with the workshop gateway's esbuild
// and the packages it installs.

import { createRequire } from "node:module";
import { basename, join, resolve } from "node:path";
import { gateway } from "../lib/checkout.ts";

// Bundles each of `scripts`, which are paths in the checkout or absolute ones,
// by the address it is served at. A script can import the gateway's own from
// "gateway/", such as "gateway/terminal-theme".
export async function bundle(checkout: string, scripts: Record<string, string>): Promise<Map<string, Buffer>> {
  const directory = join(checkout, gateway);
  const esbuild = createRequire(join(directory, "package.json"))("esbuild");
  const addresses = Object.keys(scripts);
  const { outputFiles } = await esbuild.build({
    entryPoints: Object.fromEntries(addresses.map((address, index) => [index, resolve(checkout, scripts[address])])),
    bundle: true,
    format: "iife",
    outdir: "/",
    write: false,
    logLevel: "silent",
    alias: { gateway: join(directory, "src/frontend/scripts") },
    nodePaths: [join(directory, "node_modules")],
  });
  await esbuild.stop();
  return new Map(
    outputFiles.map(({ path, contents }: { path: string; contents: Uint8Array }) => [
      addresses[Number(basename(path, ".js"))],
      Buffer.from(contents),
    ]),
  );
}
